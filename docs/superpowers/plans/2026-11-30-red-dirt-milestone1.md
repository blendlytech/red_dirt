# Red Dirt (Milestone 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Milestone 1 of *Red Dirt*—a grounded, visually realistic 3D baseball Steam reimagining of *Bush League Baseball* featuring anatomically accurate (`1:7.5–1:8`) ballplayers, 2K photorealistic scouting portraits, two PBR regional stadiums, deterministic `120 Hz` swept-ballistics and rough red-clay mechanics, a regional-cable broadcast HUD, booth announcer commentary, and 3-choice gritty dugout dilemmas.

**Architecture:** Strict unidirectional four-layer TypeScript architecture (`src/sim/` pure `120 Hz` deterministic baseball physics and regulation rules backed by Structure-of-Arrays typed buffers -> `src/render/` `60 FPS` Three.js PBR regional stadiums and 19-bone `mixamorig` skinned `1:7.7` athletes with hardware presets from `Intel UHD 605` up to `ultra` -> `src/ui/` crisp broadcast HUD, 2K portraits, and 1P/2P/XInput controls -> `src/events/` decoupled Hank Mercer booth audio and 3-choice clubhouse event engine), packaged for Steam via Vite + Electron (`asar: true` with `steamworks.js` `asarUnpack`).

**Tech Stack:** TypeScript `5.7`, Three.js `0.172` (`WebGLRenderer`, `GLTFLoader`, `SkeletonUtils`), Vite `6.1`, Vitest `3.0`, Playwright `1.50`, Electron `34.2` + `electron-builder` `25.1` + `steamworks.js` `0.3.2`, Web Audio API, Gemini 2K Image Pipeline, Claude Code CLI `2.1.310` (`--model opus` / `--model sonnet`).

---

## File Structure & Ownership Map

```text
c:/Users/DELL/red_dirt/
├── package.json                              # Scripts, deps, electron-builder asar + asarUnpack config
├── tsconfig.json                             # Strict ESNext + bundler resolution for three/addons/*
├── vite.config.ts                            # Relative base './' for Electron file:// & dev server
├── playwright.config.ts                      # Visual grading & headless WebGL verification config
├── index.html                                # Layered #scene-root WebGL canvas + #hud-root overlay
├── resources/
│   └── steam_appid.txt                       # Local Steamworks dev ID (480) for standalone testing
├── electron/
│   └── main.cjs                              # Steam overlay hook, safe steamworks.js init, BrowserWindow
├── scripts/
│   ├── fetch-cc0-textures.mjs                # Optional Poly Haven CC0 1K/2K PBR downloader (User-Agent)
│   └── generate-portraits-manifest.mjs       # Validates 30 athlete 2K portrait assets & generates manifest
├── src/
│   ├── sim/                                  # [Owner: Claude Opus 5.5] ZERO DOM / Three.js imports
│   │   ├── coordinates.ts                    # Right-handed MLB/Indy diamond metric constants & Vec3 math
│   │   ├── rng.ts                            # Deterministic Mulberry32 PRNG for reproducible hops/events
│   │   ├── roster-pool.ts                    # 512-slot Float32Array/Uint16Array SoA ratings & fatigue
│   │   ├── clubs-data.ts                     # Washita RedHawks & Ironworks Railmen (30 realistic players)
│   │   ├── ballistics.ts                     # 120 Hz Alan Nathan drag + 3D Magnus spin + stamina scatter
│   │   ├── bat-contact.ts                    # Swept wood-bat collision (q=0.20), timing & barrel physics
│   │   ├── dirt-fielding.ts                  # Zone restitution, ±4°–12° red-clay bad hops, scoops, throws
│   │   └── rules-engine.ts                   # 9-inning + extra rules, AI, Practice & HR Derby controllers
│   ├── render/                               # [Owner: Gemini 4 Carbon] Three.js 3D PBR visual layer
│   │   ├── quality-manager.ts                # UHD 605 auto-detect (integrated/balanced/ultra) & recovery
│   │   ├── textures/
│   │   │   └── pbr-surfaces.ts               # Procedural + CC0 PBR maps (red clay, grass, timber, tin)
│   │   ├── athlete-rig.ts                    # 1:7.7 19-bone mixamorig SkinnedMesh, gear, uRedClayStain
│   │   ├── stadiums/
│   │   │   ├── stadium-types.ts              # Shared wall profile & lighting contracts
│   │   │   ├── washita-municipal.ts          # Afternoon sun, 330/402/325 timber wall, rutted red clay
│   │   │   └── ironworks-fairgrounds.ts      # Twilight 6-tower floodlights, 312 RF 18ft corrugated tin
│   │   ├── camera-director.ts                # Batter, Pitcher, BroadcastHigh & FieldingFollow rigs
│   │   └── field-scene.ts                    # Master 3D scene syncing SimSnapshot -> 18 athletes + ball
│   ├── ui/                                   # [Owner: Claude Sonnet 5.5] Broadcast HUD & Input layer
│   │   ├── styles.css                        # Regional-cable TV scorebug, scouting card & modal styling
│   │   ├── portraits.ts                      # 2K Gemini portrait loader + crossfade + procedural fallback
│   │   ├── input-controller.ts               # 1P KB/Mouse, 2P Shared KB & hot-plug XInput Gamepad API
│   │   └── broadcast-hud.ts                  # Scorebug, strike zone, meters, mode/quality menus
│   ├── events/                               # [Owner: Claude Sonnet 5.5] Decoupled Booth & Dugout layer
│   │   ├── field-audio.ts                    # Wood-bat crack, mitt pop, dirt slide & radio booth EQ
│   │   ├── hank-mercer-booth.ts              # Deadpan minor-league play-by-play & error reactions
│   │   └── dugout-events.ts                  # 6 gritty 3-choice clubhouse dilemmas with hidden odds
│   └── main.ts                               # [Owner: Gemini 4 Carbon] Fixed-step accumulator & wiring
└── tests/
    ├── sim/
    │   ├── coordinates.test.ts
    │   ├── roster-pool.test.ts
    │   ├── ballistics.test.ts
    │   ├── bat-contact.test.ts
    │   └── rules-engine.test.ts
    ├── render/
    │   ├── quality-manager.test.ts
    │   ├── athlete-rig.test.ts
    │   └── stadiums.test.ts
    ├── ui/
    │   └── input-hud.test.ts
    ├── events/
    │   └── dugout-events.test.ts
    └── e2e/
        └── visual-grading.spec.ts            # Multi-camera screenshot & zero-error grading harness
```

## Multi-Agent Parallel Dependency Graph

```text
Task 1 (Scaffold & Coordinates — Gemini 4 Carbon)
  ├──► Track A [Claude Opus 5.5]:   Task 2 (Roster SoA) ──► Task 3 (Ballistics) ──► Task 4 (Bat Contact) ──► Task 5 (Fielding & Rules) ─┐
  ├──► Track B [Gemini 4 Carbon]:   Task 6 (GPU & PBR)  ──► Task 7 (1:7.7 Athlete Rig) ──► Task 8 (2 Stadiums & Cameras) ──────────────┼──► Task 11 (Integration & Visual Grading)
  └──► Track C [Claude Sonnet 5.5]: Task 9 (Portraits, HUD & Inputs) ──► Task 10 (Hank Mercer Audio & 3-Choice Dugout Events) ─────────┘
```

* **Claude Code Non-Interactive Dispatch Pattern (when delegating via CLI):**
  * Opus 5.5 (`src/sim/`): `claude -p --model opus --permission-mode acceptEdits "<Full Task Text>"`
  * Sonnet 5.5 (`src/ui/`, `src/events/`): `claude -p --model sonnet --permission-mode acceptEdits "<Full Task Text>"`
* **User Permission Reminder (`<user_rules>`):** Ask user permission before running `npm install`, running the full test suite across the repo, or deleting files.

---

### Task 1: Project Scaffolding, Electron + Steamworks `asarUnpack` Config & Diamond Coordinate Contract

**Owner:** Gemini 4 Carbon  
**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `.gitignore`
- Create: `index.html`
- Create: `resources/steam_appid.txt`
- Create: `electron/main.cjs`
- Create: `src/sim/coordinates.ts`
- Test: `tests/sim/coordinates.test.ts`

- [ ] **Step 1: Create `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`, `resources/steam_appid.txt`, and `electron/main.cjs`**

Write `package.json`:
```json
{
  "name": "red-dirt",
  "version": "0.1.0",
  "private": true,
  "description": "Red Dirt — Realistic Independent Baseball for Steam",
  "main": "electron/main.cjs",
  "type": "module",
  "scripts": {
    "dev": "vite --port 5173 --strictPort",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --port 4173 --strictPort",
    "electron:dev": "electron .",
    "pack:steam": "npm run build && electron-builder --dir",
    "dist:steam": "npm run build && electron-builder",
    "test": "vitest run",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "steamworks.js": "^0.3.2",
    "three": "^0.172.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.1",
    "@types/node": "^22.13.0",
    "@types/three": "^0.172.0",
    "electron": "^34.2.0",
    "electron-builder": "^25.1.8",
    "jsdom": "^26.0.0",
    "typescript": "^5.7.3",
    "vite": "^6.1.0",
    "vitest": "^3.0.5"
  },
  "build": {
    "appId": "tech.blendly.reddirt",
    "productName": "Red Dirt",
    "asar": true,
    "asarUnpack": [
      "node_modules/steamworks.js/**/*",
      "**/*.node"
    ],
    "files": [
      "dist/**/*",
      "electron/**/*"
    ],
    "extraFiles": [
      {
        "from": "resources/steam_appid.txt",
        "to": "steam_appid.txt"
      }
    ],
    "win": {
      "target": ["dir", "nsis"]
    }
  }
}
```

Write `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true
  },
  "include": ["src", "tests"]
}
```

Write `vite.config.ts`:
```ts
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
```

Write `.gitignore`:
```text
node_modules/
dist/
release/
test-results/
playwright-report/
.superpowers/
*.log
```

Write `resources/steam_appid.txt`:
```text
480
```

Write `electron/main.cjs`:
```js
const { app, BrowserWindow } = require('electron');
const path = require('path');

let steamClient = null;
try {
  const steamworks = require('steamworks.js');
  if (typeof steamworks.electronEnableSteamOverlay === 'function') {
    steamworks.electronEnableSteamOverlay();
  }
  steamClient = steamworks.init(480);
} catch (err) {
  console.warn('[Red Dirt] Running without active Steam client:', err.message);
}

app.commandLine.appendSwitch('enable-gamepad-extensions');

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#12100e',
    title: 'Red Dirt',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
```

Write `index.html`:
```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Red Dirt — Independent League Baseball</title>
  </head>
  <body>
    <div id="app-shell">
      <canvas id="scene-canvas" aria-label="Red Dirt 3D Ballpark Viewport"></canvas>
      <div id="hud-root"></div>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Request user approval (per `<user_rules>`) and install npm dependencies**

Run (after user approval): `npm install`
Expected: `added ... packages` with exit code `0`.

- [ ] **Step 3: Write the failing coordinate-system test (`tests/sim/coordinates.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import {
  BASE_POSITIONS,
  DIAMOND_METERS,
  STRIKE_ZONE,
  vec3Add,
  vec3Cross,
  vec3Distance,
  vec3Length,
  vec3Normalize,
  vec3Scale,
} from '../../src/sim/coordinates';

describe('Diamond Right-Handed Metric Coordinate Contract', () => {
  it('places bases exactly 90 feet (27.432m) apart in Three.js right-handed space', () => {
    expect(BASE_POSITIONS.home).toEqual([0, 0, 0]);
    expect(vec3Distance(BASE_POSITIONS.home, BASE_POSITIONS.first)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.first, BASE_POSITIONS.second)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.second, BASE_POSITIONS.third)).toBeCloseTo(27.432, 3);
    expect(vec3Distance(BASE_POSITIONS.third, BASE_POSITIONS.home)).toBeCloseTo(27.432, 3);
    expect(BASE_POSITIONS.first[0]).toBeGreaterThan(0);  // +X is 1B / Right Field
    expect(BASE_POSITIONS.third[0]).toBeLessThan(0);     // -X is 3B / Left Field
    expect(BASE_POSITIONS.second[2]).toBeLessThan(0);    // -Z is Center Field
  });

  it('produces +Y upward Magnus direction for RHP 4-seam backspin (-X spin x +Z velocity)', () => {
    const backspinAxis = vec3Normalize([-1, 0, 0]);
    const pitchDir = vec3Normalize([0, 0, 1]);
    const magnusDir = vec3Cross(backspinAxis, pitchDir);
    expect(magnusDir[0]).toBeCloseTo(0, 5);
    expect(magnusDir[1]).toBeCloseTo(1, 5);
    expect(magnusDir[2]).toBeCloseTo(0, 5);
  });

  it('defines regulation mound distance (18.44m) and 17-inch home plate strike zone', () => {
    expect(DIAMOND_METERS.moundRubberZ).toBeCloseTo(-18.44, 2);
    expect(DIAMOND_METERS.moundHeightY).toBeCloseTo(0.254, 3);
    expect(STRIKE_ZONE.halfWidthX * 2).toBeCloseTo(0.4318, 4);
    const v = vec3Add([1, 2, 3], vec3Scale([2, 0, -1], 2));
    expect(vec3Length(v)).toBeCloseTo(Math.hypot(5, 2, 1), 5);
  });
});
```

- [ ] **Step 4: Run `coordinates.test.ts` to verify it fails**

Run: `npx vitest run tests/sim/coordinates.test.ts`
Expected: FAIL (`Cannot find module '../../src/sim/coordinates'`).

- [ ] **Step 5: Implement `src/sim/coordinates.ts`**

```ts
export type Vec3 = readonly [number, number, number];

export const FEET_TO_METERS = 0.3048;
export const MPH_TO_MPS = 0.44704;
export const MPS_TO_MPH = 2.23693629;

const BASEPATH_M = 90 * FEET_TO_METERS; // 27.432 m
const DIAG_HALF_M = BASEPATH_M / Math.SQRT2; // 19.397353 m

/**
 * Right-handed Three.js metric coordinate contract:
 * - Origin (0, 0, 0): Rear white apex of Home Plate on level ground.
 * - +Y: Skyward vertical up.
 * - -Z: From Home Plate straight through Pitcher's Rubber (-18.44m) & 2B (-38.795m) to CF.
 * - +X: First-Base / Right-Field side.
 * - -X: Third-Base / Left-Field side.
 */
export const DIAMOND_METERS = {
  basepath: BASEPATH_M,
  moundRubberZ: -60.5 * FEET_TO_METERS, // -18.4404 m
  pitchReleaseZ: -55.0 * FEET_TO_METERS, // -16.764 m (~5.5 ft extension in front of rubber)
  moundHeightY: 10 * 0.0254, // 0.254 m (10 inches)
  ballRadius: 0.0368,
  ballMassKg: 0.145,
} as const;

export const BASE_POSITIONS: Record<'home' | 'first' | 'second' | 'third', Vec3> = {
  home: [0, 0, 0],
  first: [DIAG_HALF_M, 0, -DIAG_HALF_M],
  second: [0, 0, -DIAG_HALF_M * 2],
  third: [-DIAG_HALF_M, 0, -DIAG_HALF_M],
};

export const STRIKE_ZONE = {
  halfWidthX: (17 * 0.0254) / 2, // 0.2159 m (half of 17-inch plate)
  bottomY: 0.48,
  topY: 1.08,
  frontPlateZ: -0.2159,
} as const;

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Length(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function vec3Distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function vec3Normalize(v: Vec3): Vec3 {
  const len = vec3Length(v);
  return len > 1e-8 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 0];
}

export function vec3Lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
```

- [ ] **Step 6: Run `coordinates.test.ts` and verify PASS**

Run: `npx vitest run tests/sim/coordinates.test.ts`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 7: Commit Task 1**

```powershell
git add package.json tsconfig.json vite.config.ts .gitignore index.html resources/steam_appid.txt electron/main.cjs src/sim/coordinates.ts tests/sim/coordinates.test.ts
git commit -m "feat(core): scaffold Vite/Three/Electron Steam config and metric diamond coordinates"
```

---

### Task 2: Structure-of-Arrays `RosterPool`, Deterministic PRNG & Two 15-Man Independent Clubs

**Owner:** Claude Opus 5.5  
**Files:**
- Create: `src/sim/rng.ts`
- Create: `src/sim/roster-pool.ts`
- Create: `src/sim/clubs-data.ts`
- Test: `tests/sim/roster-pool.test.ts`

- [ ] **Step 1: Write the failing `RosterPool` & clubs test (`tests/sim/roster-pool.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/sim/rng';
import { RosterPool } from '../../src/sim/roster-pool';
import { createDefaultClubs } from '../../src/sim/clubs-data';

describe('Structure-of-Arrays RosterPool & Independent League Clubs', () => {
  it(' produces deterministic sequences from Mulberry32 PRNG', () => {
    const a = createSeededRng(1984);
    const b = createSeededRng(1984);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('allocates contiguous typed arrays for 512 athletes and decays pitcher stamina cleanly', () => {
    const pool = new RosterPool(512);
    const idx = pool.registerAthlete({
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
    });

    expect(pool.stamina[idx]).toBeCloseTo(1.0, 4);
    pool.applyPitchFatigue(idx, 1.0); // high-effort fastball
    expect(pool.stamina[idx]!).toBeLessThan(1.0);
    expect(pool.stamina[idx]!).toBeGreaterThan(0.97);
    expect(pool.pitchesThrown[idx]).toBe(1);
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
});
```

- [ ] **Step 2: Run `roster-pool.test.ts` to verify it fails**

Run: `npx vitest run tests/sim/roster-pool.test.ts`
Expected: FAIL (`Cannot find module '../../src/sim/rng'`).

- [ ] **Step 3: Implement `src/sim/rng.ts`, `src/sim/roster-pool.ts`, and `src/sim/clubs-data.ts`**

Write `src/sim/rng.ts`:
```ts
export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  gaussian(): number;
}

export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    gaussian(): number {
      const u1 = Math.max(1e-7, next());
      const u2 = next();
      return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    },
  };
}
```

Write `src/sim/roster-pool.ts`:
```ts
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
```

Write `src/sim/clubs-data.ts`:
```ts
import { AthleteRegistration, FieldPosition, PitchType, RosterPool } from './roster-pool';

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
      skinToneHex: SKIN_TONES[idx % SKIN_TONES.length]!,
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
  const fieldAlignment = {} as Record<FieldPosition, number>;
  starters.forEach((pIdx) => {
    fieldAlignment[pool.getMeta(pIdx).primaryPos] = pIdx;
  });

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
```

- [ ] **Step 4: Run `roster-pool.test.ts` and verify PASS**

Run: `npx vitest run tests/sim/roster-pool.test.ts`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Commit Task 2**

```powershell
git add src/sim/rng.ts src/sim/roster-pool.ts src/sim/clubs-data.ts tests/sim/roster-pool.test.ts
git commit -m "feat(sim): add SoA RosterPool, Mulberry32 PRNG, and two 15-man independent clubs"
```

---

### Task 3: `120 Hz` Swept Pitch Ballistics (Alan Nathan Drag + 3D Magnus Lift + Stamina Scatter)

**Owner:** Claude Opus 5.5  
**Files:**
- Create: `src/sim/ballistics.ts`
- Test: `tests/sim/ballistics.test.ts`

- [ ] **Step 1: Write the failing ballistics test (`tests/sim/ballistics.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/sim/rng';
import { createPitchDelivery, simulateFullPitchTrajectory, SIM_DT } from '../../src/sim/ballistics';

describe('120 Hz Swept Pitch Ballistics (Alan Nathan Drag + Magnus Lift)', () => {
  it('runs at exact 1/120s fixed step and keeps 4-seam fastballs higher at the plate than 12-6 curveballs', () => {
    expect(SIM_DT).toBeCloseTo(1 / 120, 6);
    const rng = createSeededRng(42);
    const target: [number, number] = [0, 0.78];

    const fastball = createPitchDelivery({
      pitchType: 'four_seam',
      throws: 'R',
      targetPlateXY: target,
      velocityRating: 85,
      breakRating: 75,
      controlRating: 95,
      stamina: 1.0,
      effort: 0.9,
      rng,
    });
    const curve = createPitchDelivery({
      pitchType: 'curveball',
      throws: 'R',
      targetPlateXY: target,
      velocityRating: 85,
      breakRating: 85,
      controlRating: 95,
      stamina: 1.0,
      effort: 0.85,
      rng,
    });

    const fbRes = simulateFullPitchTrajectory(fastball);
    const cbRes = simulateFullPitchTrajectory(curve);

    expect(fbRes.releaseMph).toBeGreaterThan(88);
    expect(cbRes.releaseMph).toBeLessThan(fbRes.releaseMph - 10);
    // Pure gravity vs upward Magnus carry vs downward topspin bite
    expect(fbRes.magnusDeltaY).toBeGreaterThan(0.12);
    expect(cbRes.magnusDeltaY).toBeLessThan(-0.10);
  });

  it('increases release target scatter and lowers spin when pitcher stamina is depleted', () => {
    const freshRng = createSeededRng(100);
    const tiredRng = createSeededRng(100);

    let freshMissSum = 0;
    let tiredMissSum = 0;
    for (let i = 0; i < 40; i++) {
      const fresh = simulateFullPitchTrajectory(
        createPitchDelivery({
          pitchType: 'slider',
          throws: 'R',
          targetPlateXY: [0.1, 0.75],
          velocityRating: 82,
          breakRating: 80,
          controlRating: 65,
          stamina: 1.0,
          effort: 0.9,
          rng: freshRng,
        }),
      );
      const tired = simulateFullPitchTrajectory(
        createPitchDelivery({
          pitchType: 'slider',
          throws: 'R',
          targetPlateXY: [0.1, 0.75],
          velocityRating: 82,
          breakRating: 80,
          controlRating: 65,
          stamina: 0.2,
          effort: 0.9,
          rng: tiredRng,
        }),
      );
      freshMissSum += Math.hypot(fresh.plateX - 0.1, fresh.plateY - 0.75);
      tiredMissSum += Math.hypot(tired.plateX - 0.1, tired.plateY - 0.75);
    }
    expect(tiredMissSum).toBeGreaterThan(freshMissSum * 1.6);
  });
});
```

- [ ] **Step 2: Run `ballistics.test.ts` to verify it fails**

Run: `npx vitest run tests/sim/ballistics.test.ts`
Expected: FAIL (`Cannot find module '../../src/sim/ballistics'`).

- [ ] **Step 3: Implement `src/sim/ballistics.ts`**

```ts
import {
  DIAMOND_METERS,
  MPH_TO_MPS,
  MPS_TO_MPH,
  STRIKE_ZONE,
  Vec3,
  vec3Add,
  vec3Cross,
  vec3Length,
  vec3Normalize,
  vec3Scale,
} from './coordinates';
import { PitchType } from './roster-pool';
import { SeededRng } from './rng';

export const SIM_DT = 1 / 120;
const GRAVITY_Y = -9.80665;
const AIR_DENSITY = 1.2; // kg/m^3
const BALL_AREA = Math.PI * DIAMOND_METERS.ballRadius * DIAMOND_METERS.ballRadius; // 0.004254 m^2
const DRAG_CD = 0.33;

export interface PitchDeliveryInput {
  pitchType: PitchType;
  throws: 'R' | 'L';
  targetPlateXY: readonly [number, number];
  velocityRating: number; // 0..100
  breakRating: number; // 0..100
  controlRating: number; // 0..100
  stamina: number; // 0.1..1.0
  effort: number; // 0..1
  rng: SeededRng;
}

export interface PitchState {
  pitchType: PitchType;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  spinAxis: Vec3;
  spinRpm: number;
  releaseMph: number;
  elapsedSec: number;
  crossedPlate: boolean;
  plateX: number;
  plateY: number;
  isStrikeZone: boolean;
}

export interface PitchTrajectorySummary {
  releaseMph: number;
  plateX: number;
  plateY: number;
  flightTimeSec: number;
  isStrikeZone: boolean;
  magnusDeltaY: number;
  samples: Vec3[];
}

interface PitchArchetype {
  baseMph: number;
  velScale: number;
  baseRpm: number;
  spinRhp: Vec3; // Right-handed spin axis (left-handed mirrors Y & Z components across X)
}

const ARCHETYPES: Record<PitchType, PitchArchetype> = {
  // RHP throwing +Z: -X spin = upward ride (+Y); -Y spin = arm-side run (-X); +Y spin = glove-side break (+X)
  four_seam: { baseMph: 84, velScale: 0.14, baseRpm: 2220, spinRhp: [-0.96, -0.26, 0.08] },
  two_seam: { baseMph: 82.5, velScale: 0.13, baseRpm: 2080, spinRhp: [-0.68, -0.72, 0.12] },
  curveball: { baseMph: 71, velScale: 0.09, baseRpm: 2480, spinRhp: [0.94, 0.31, -0.12] },
  slider: { baseMph: 78.5, velScale: 0.11, baseRpm: 2380, spinRhp: [-0.22, 0.78, 0.58] },
  changeup: { baseMph: 75.5, velScale: 0.1, baseRpm: 1680, spinRhp: [-0.62, -0.77, 0.14] },
};

export function computeBallAerodynamicAccel(vel: Vec3, spinAxis: Vec3, spinRpm: number): Vec3 {
  const speed = vec3Length(vel);
  if (speed < 0.05) return [0, GRAVITY_Y, 0];

  const dyn = 0.5 * AIR_DENSITY * BALL_AREA * speed * speed;
  const vHat = vec3Normalize(vel);
  const dragAccel = vec3Scale(vHat, (-dyn * DRAG_CD) / DIAMOND_METERS.ballMassKg);

  const omegaRad = (spinRpm * 2 * Math.PI) / 60;
  const spinFactor = (DIAMOND_METERS.ballRadius * omegaRad) / speed;
  const liftCl = spinFactor > 1e-4 ? 1 / (2.32 + 0.4 / spinFactor) : 0;
  const magnusDir = vec3Cross(spinAxis, vHat);
  const magnusAccel = vec3Scale(magnusDir, (dyn * liftCl) / DIAMOND_METERS.ballMassKg);

  return [
    dragAccel[0] + magnusAccel[0],
    GRAVITY_Y + dragAccel[1] + magnusAccel[1],
    dragAccel[2] + magnusAccel[2],
  ];
}

export function createPitchDelivery(input: PitchDeliveryInput): PitchState {
  const arch = ARCHETYPES[input.pitchType];
  const staminaFactor = 0.72 + 0.28 * Math.max(0.1, Math.min(1, input.stamina));
  const effortBoost = (input.effort - 0.5) * 3.2;
  const releaseMph =
    (arch.baseMph + input.velocityRating * arch.velScale + effortBoost) *
    (0.88 + 0.12 * staminaFactor);
  const speedMps = releaseMph * MPH_TO_MPS;

  const handSign = input.throws === 'R' ? -1 : 1; // RHP releases on 3B side (-X)
  const releasePos: Vec3 = [handSign * 0.52, DIAMOND_METERS.moundHeightY + 1.62, DIAMOND_METERS.pitchReleaseZ];

  const spinRpm =
    arch.baseRpm * (0.75 + (input.breakRating / 100) * 0.35) * staminaFactor;
  const rawAxis: Vec3 =
    input.throws === 'R'
      ? arch.spinRhp
      : [arch.spinRhp[0], -arch.spinRhp[1], -arch.spinRhp[2]];
  const spinAxis = vec3Normalize(rawAxis);

  // Control + stamina scatter around intended plate target
  const controlNorm = Math.max(0, Math.min(1, input.controlRating / 100));
  const fatiguePenalty = 1 + (1 - input.stamina) * 1.85;
  const sigmaMeters = (0.035 + (1 - controlNorm) * 0.145) * fatiguePenalty;
  const aimedX = input.targetPlateXY[0] + input.rng.gaussian() * sigmaMeters;
  const aimedY = input.targetPlateXY[1] + input.rng.gaussian() * sigmaMeters;

  // Estimate lead compensation for gravity + nominal Magnus so pitcher aims the break into target
  const distZ = STRIKE_ZONE.frontPlateZ - releasePos[2];
  const approxTime = distZ / (speedMps * 0.92);
  const approxAccel = computeBallAerodynamicAccel([0, 0, speedMps * 0.92], spinAxis, spinRpm);
  const compX = aimedX - 0.5 * approxAccel[0] * approxTime * approxTime;
  const compY = aimedY - 0.5 * approxAccel[1] * approxTime * approxTime;

  const launchDir = vec3Normalize([
    compX - releasePos[0],
    compY - releasePos[1],
    distZ,
  ]);
  const vel = vec3Scale(launchDir, speedMps);

  return {
    pitchType: input.pitchType,
    pos: releasePos,
    prevPos: releasePos,
    vel,
    spinAxis,
    spinRpm,
    releaseMph: speedMps * MPS_TO_MPH,
    elapsedSec: 0,
    crossedPlate: false,
    plateX: aimedX,
    plateY: aimedY,
    isStrikeZone: false,
  };
}

export function stepPitchBallistics(state: PitchState, dt = SIM_DT): PitchState {
  const a1 = computeBallAerodynamicAccel(state.vel, state.spinAxis, state.spinRpm);
  const midVel = vec3Add(state.vel, vec3Scale(a1, dt * 0.5));
  const a2 = computeBallAerodynamicAccel(midVel, state.spinAxis, state.spinRpm);
  const nextVel = vec3Add(state.vel, vec3Scale(a2, dt));
  const nextPos = vec3Add(state.pos, vec3Scale(vec3Add(state.vel, nextVel), dt * 0.5));

  let crossedPlate = state.crossedPlate;
  let plateX = state.plateX;
  let plateY = state.plateY;
  let isStrikeZone = state.isStrikeZone;

  if (!crossedPlate && state.pos[2] <= STRIKE_ZONE.frontPlateZ && nextPos[2] >= STRIKE_ZONE.frontPlateZ) {
    const denom = nextPos[2] - state.pos[2];
    const alpha = denom > 1e-8 ? (STRIKE_ZONE.frontPlateZ - state.pos[2]) / denom : 0;
    plateX = state.pos[0] + (nextPos[0] - state.pos[0]) * alpha;
    plateY = state.pos[1] + (nextPos[1] - state.pos[1]) * alpha;
    crossedPlate = true;
    const r = DIAMOND_METERS.ballRadius;
    isStrikeZone =
      Math.abs(plateX) <= STRIKE_ZONE.halfWidthX + r &&
      plateY >= STRIKE_ZONE.bottomY - r &&
      plateY <= STRIKE_ZONE.topY + r;
  }

  return {
    ...state,
    prevPos: state.pos,
    pos: nextPos,
    vel: nextVel,
    elapsedSec: state.elapsedSec + dt,
    crossedPlate,
    plateX,
    plateY,
    isStrikeZone,
  };
}

export function simulateFullPitchTrajectory(initial: PitchState): PitchTrajectorySummary {
  let cur = initial;
  let spinless: PitchState = { ...initial, spinRpm: 0 };
  const samples: Vec3[] = [initial.pos];

  while (!cur.crossedPlate && cur.elapsedSec < 1.5 && cur.pos[2] < 1.2) {
    cur = stepPitchBallistics(cur, SIM_DT);
    spinless = stepPitchBallistics(spinless, SIM_DT);
    samples.push(cur.pos);
  }

  return {
    releaseMph: initial.releaseMph,
    plateX: cur.plateX,
    plateY: cur.plateY,
    flightTimeSec: cur.elapsedSec,
    isStrikeZone: cur.isStrikeZone,
    magnusDeltaY: cur.pos[1] - spinless.pos[1],
    samples,
  };
}
```

- [ ] **Step 4: Run `ballistics.test.ts` and verify PASS**

Run: `npx vitest run tests/sim/ballistics.test.ts`
Expected: `1 passed (2)` with exit code `0`.

- [ ] **Step 5: Commit Task 3**

```powershell
git add src/sim/ballistics.ts tests/sim/ballistics.test.ts
git commit -m "feat(sim): implement 120 Hz Alan Nathan pitch ballistics and stamina scatter"
```

---

### Task 4: Swept Wood-Bat Contact Model ($q = 0.20$) & Anti-Tunneling Barrel Physics

**Owner:** Claude Opus 5.5  
**Files:**
- Create: `src/sim/bat-contact.ts`
- Test: `tests/sim/bat-contact.test.ts`

- [ ] **Step 1: Write the failing wood-bat contact test (`tests/sim/bat-contact.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { resolveBatBallContact } from '../../src/sim/bat-contact';
import { MPH_TO_MPS } from '../../src/sim/coordinates';

describe('Swept Wood-Bat Contact Physics (Alan Nathan q=0.20)', () => {
  it('detects swept segment intersection at 100 mph without tunneling and caps exit velocity <= 116 mph', () => {
    const pitchSpeedMps = 100 * MPH_TO_MPS; // 44.7 m/s (~0.37 m per 120Hz step)
    const result = resolveBatBallContact({
      ballPrevPos: [0.0, 0.78, -0.42],
      ballPos: [0.0, 0.78, -0.05],
      ballVel: [0, -1.2, pitchSpeedMps],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.0, 0.765], // Slightly under center -> line drive / carry
      timingOffsetMs: -4, // Slightly early pull for RHB
      batterHands: 'R',
      swingType: 'power',
      contactRating: 82,
      powerRating: 88,
    });

    expect(result.outcome).toBe('fair_or_foul_in_play');
    expect(result.exitVelocityMph).toBeGreaterThan(96);
    expect(result.exitVelocityMph).toBeLessThanOrEqual(116);
    expect(result.launchAngleDeg).toBeGreaterThan(10);
    expect(result.launchAngleDeg).toBeLessThan(34);
    expect(result.sprayAngleDeg).toBeLessThan(0); // RHB early pull goes toward LF (-X)
  });

  it('produces weak topped grounders when barrel strikes above ball center and foul tips on grazing misses', () => {
    const topped = resolveBatBallContact({
      ballPrevPos: [0.02, 0.72, -0.4],
      ballPos: [0.02, 0.72, -0.05],
      ballVel: [0, -1.5, 38],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.02, 0.765], // Barrel above ball center -> grounder
      timingOffsetMs: 12,
      batterHands: 'R',
      swingType: 'contact',
      contactRating: 70,
      powerRating: 60,
    });
    expect(topped.outcome).toBe('fair_or_foul_in_play');
    expect(topped.launchAngleDeg).toBeLessThan(2);

    const whiff = resolveBatBallContact({
      ballPrevPos: [0.0, 0.75, -0.4],
      ballPos: [0.0, 0.75, -0.05],
      ballVel: [0, -1.5, 41],
      swingPlaneZ: -0.2159,
      batSweetSpotXY: [0.35, 1.05],
      timingOffsetMs: 65,
      batterHands: 'R',
      swingType: 'power',
      contactRating: 60,
      powerRating: 70,
    });
    expect(whiff.outcome).toBe('swinging_miss');
  });
});
```

- [ ] **Step 2: Run `bat-contact.test.ts` to verify it fails**

Run: `npx vitest run tests/sim/bat-contact.test.ts`
Expected: FAIL (`Cannot find module '../../src/sim/bat-contact'`).

- [ ] **Step 3: Implement `src/sim/bat-contact.ts`**

```ts
import { DIAMOND_METERS, MPH_TO_MPS, MPS_TO_MPH, Vec3, vec3Length, vec3Normalize } from './coordinates';

const WOOD_BAT_COLLISION_Q = 0.2; // Alan Nathan ash/maple collision efficiency
const BARREL_RADIUS_M = 0.033; // 6.6 cm (2.6 in) wood barrel diameter
const MAX_EXIT_MPH = 116.0;

export interface BatContactInput {
  ballPrevPos: Vec3;
  ballPos: Vec3;
  ballVel: Vec3;
  swingPlaneZ: number;
  batSweetSpotXY: readonly [number, number];
  timingOffsetMs: number; // Negative = early (pull), Positive = late (oppo)
  batterHands: 'R' | 'L';
  swingType: 'contact' | 'power';
  contactRating: number; // 0..100
  powerRating: number; // 0..100
}

export interface BatContactResult {
  outcome: 'no_crossing' | 'swinging_miss' | 'foul_tip' | 'fair_or_foul_in_play';
  contactPoint: Vec3;
  exitVel: Vec3;
  exitVelocityMph: number;
  launchAngleDeg: number;
  sprayAngleDeg: number;
  battedSpinAxis: Vec3;
  battedSpinRpm: number;
}

export function resolveBatBallContact(input: BatContactInput): BatContactResult {
  const z0 = input.ballPrevPos[2];
  const z1 = input.ballPos[2];
  if (z0 > input.swingPlaneZ || z1 < input.swingPlaneZ) {
    return emptyResult('no_crossing', input.ballPos);
  }

  // Swept interpolation along the 120Hz ball segment to exact swing plane Z
  const denom = z1 - z0;
  const alpha = denom > 1e-8 ? (input.swingPlaneZ - z0) / denom : 0;
  const ballAtPlaneX = input.ballPrevPos[0] + (input.ballPos[0] - input.ballPrevPos[0]) * alpha;
  const ballAtPlaneY = input.ballPrevPos[1] + (input.ballPos[1] - input.ballPrevPos[1]) * alpha;
  const contactPoint: Vec3 = [ballAtPlaneX, ballAtPlaneY, input.swingPlaneZ];

  // Timing window check (ms): contact swing forgives wider timing than power swing
  const timingWindowMs =
    (input.swingType === 'contact' ? 46 : 34) + (input.contactRating / 100) * 14;
  if (Math.abs(input.timingOffsetMs) > timingWindowMs) {
    return emptyResult('swinging_miss', contactPoint);
  }

  // Combined collision radius (ball + wood barrel + contact-rating barrel control bonus)
  const combinedRadius =
    DIAMOND_METERS.ballRadius + BARREL_RADIUS_M + (input.contactRating / 100) * 0.022;
  const dx = ballAtPlaneX - input.batSweetSpotXY[0];
  const dy = ballAtPlaneY - input.batSweetSpotXY[1]; // >0 means ball is higher than barrel (undercut -> lift)
  const radialMiss = Math.hypot(dx, dy);

  if (radialMiss > combinedRadius) {
    return emptyResult('swinging_miss', contactPoint);
  }

  const normalizedOffset = radialMiss / combinedRadius; // 0 = dead sweet spot, 1 = grazing edge
  if (normalizedOffset > 0.88) {
    return {
      ...emptyResult('foul_tip', contactPoint),
      exitVel: [dx * 12, -6, 22],
      exitVelocityMph: 52,
    };
  }

  // Alan Nathan wood-bat master formula: v_exit = (1 + q)*v_bat + q*v_pitch
  const baseBatMph =
    (input.swingType === 'power' ? 68.5 : 63.0) + (input.powerRating / 100) * 11.5;
  const timingPenalty = 1 - Math.pow(input.timingOffsetMs / timingWindowMs, 2) * 0.22;
  const sweetSpotEfficiency = Math.cos(normalizedOffset * 1.15); // Drops sharply toward end/handle
  const effectiveQ = WOOD_BAT_COLLISION_Q * (0.45 + 0.55 * sweetSpotEfficiency);

  const vBatMps = baseBatMps(baseBatMph, timingPenalty, sweetSpotEfficiency);
  const vPitchMps = vec3Length(input.ballVel);
  const rawExitMps = (1 + effectiveQ) * vBatMps + effectiveQ * vPitchMps;
  const exitVelocityMph = Math.min(MAX_EXIT_MPH, rawExitMps * MPS_TO_MPH);
  const exitSpeedMps = exitVelocityMph * MPH_TO_MPS;

  // Vertical offset dy = ballY - barrelY:
  // dy > 0 (barrel slightly below ball center) -> positive launch angle & backspin
  // dy < 0 (barrel above ball center) -> ground ball & topspin
  const normalizedDy = Math.max(-1, Math.min(1, dy / combinedRadius));
  const basePlaneDeg = input.swingType === 'power' ? 11 : 7;
  const launchAngleDeg = basePlaneDeg + normalizedDy * 48;

  // Spray angle: RHB early (timingOffsetMs < 0) pulls to LF (-X, negative sprayAngleDeg)
  const pullSign = input.batterHands === 'R' ? 1 : -1;
  const sprayAngleDeg = (input.timingOffsetMs / timingWindowMs) * 46 * pullSign + dx * 110;

  const launchRad = (launchAngleDeg * Math.PI) / 180;
  const sprayRad = (sprayAngleDeg * Math.PI) / 180;
  const horizSpeed = exitSpeedMps * Math.cos(launchRad);
  const exitVel: Vec3 = [
    horizSpeed * Math.sin(sprayRad),
    exitSpeedMps * Math.sin(launchRad),
    -horizSpeed * Math.cos(sprayRad), // Fair territory extends toward -Z!
  ];

  // Batted ball traveling toward -Z: +X spin produces upward backspin carry!
  const backspinSign = normalizedDy >= -0.08 ? 1 : -1;
  const sideSlice = Math.sin(sprayRad) * 0.35;
  const battedSpinAxis = vec3Normalize([backspinSign, sideSlice, 0]);
  const battedSpinRpm = 1400 + Math.abs(normalizedDy) * 1800;

  return {
    outcome: 'fair_or_foul_in_play',
    contactPoint,
    exitVel,
    exitVelocityMph,
    launchAngleDeg,
    sprayAngleDeg,
    battedSpinAxis,
    battedSpinRpm,
  };
}

function baseBatMps(baseBatMph: number, timingPenalty: number, sweetSpot: number): number {
  return baseBatMph * MPH_TO_MPS * timingPenalty * (0.72 + 0.28 * sweetSpot);
}

function emptyResult(
  outcome: BatContactResult['outcome'],
  contactPoint: Vec3,
): BatContactResult {
  return {
    outcome,
    contactPoint,
    exitVel: [0, 0, 0],
    exitVelocityMph: 0,
    launchAngleDeg: 0,
    sprayAngleDeg: 0,
    battedSpinAxis: [1, 0, 0],
    battedSpinRpm: 0,
  };
}
```

- [ ] **Step 4: Run `bat-contact.test.ts` and verify PASS**

Run: `npx vitest run tests/sim/bat-contact.test.ts`
Expected: `1 passed (2)` with exit code `0`.

- [ ] **Step 5: Commit Task 4**

```powershell
git add src/sim/bat-contact.ts tests/sim/bat-contact.test.ts
git commit -m "feat(sim): implement swept wood-bat collision model with anti-tunneling"
```

---

### Task 5: Rough Red-Clay Bad-Hop Fielding, Throw Meter & Regulation 9-Inning Rules + AI

**Owner:** Claude Opus 5.5  
**Files:**
- Create: `src/sim/dirt-fielding.ts`
- Create: `src/sim/rules-engine.ts`
- Test: `tests/sim/rules-engine.test.ts`

- [ ] **Step 1: Write the failing fielding & regulation rules test (`tests/sim/rules-engine.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { computeSurfaceBounce, resolveFielderAttempt } from '../../src/sim/dirt-fielding';
import { createSeededRng } from '../../src/sim/rng';
import { MatchRulesEngine } from '../../src/sim/rules-engine';
import { createDefaultClubs } from '../../src/sim/clubs-data';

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

  it('enforces balls, strikes, foul-2-strike hold, infield fly rule, force outs, and half-inning transitions', () => {
    const { pool, clubs } = createDefaultClubs();
    const engine = new MatchRulesEngine({
      mode: 'exhibition_1p',
      stadiumId: 'washita_municipal',
      awayClub: clubs[1],
      homeClub: clubs[0],
      pool,
      seed: 2026,
    });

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
});
```

- [ ] **Step 2: Run `rules-engine.test.ts` to verify it fails**

Run: `npx vitest run tests/sim/rules-engine.test.ts`
Expected: FAIL (`Cannot find module '../../src/sim/dirt-fielding'`).

- [ ] **Step 3: Implement `src/sim/dirt-fielding.ts` and `src/sim/rules-engine.ts`**

Write `src/sim/dirt-fielding.ts`:
```ts
import { BASE_POSITIONS, DIAMOND_METERS, Vec3, vec3Distance } from './coordinates';
import { FieldPosition } from './roster-pool';
import { SeededRng } from './rng';

export type SurfaceZone =
  | 'infield_red_clay'
  | 'outfield_bermuda'
  | 'warning_track'
  | 'timber_wall'
  | 'corrugated_tin_wall'
  | 'chain_link';

export type FieldingGloveOutcome = 'clean_scoop' | 'chest_knockdown' | 'booted_error';

export const DEFAULT_FIELDER_SPOTS: Record<FieldPosition, Vec3> = {
  P: [0, DIAMOND_METERS.moundHeightY, DIAMOND_METERS.moundRubberZ],
  C: [0, 0, 1.45],
  '1B': [20.5, 0, -22.5],
  '2B': [11.5, 0, -40.5],
  SS: [-11.5, 0, -40.5],
  '3B': [-19.8, 0, -21.8],
  LF: [-42.0, 0, -76.0],
  CF: [0.0, 0, -92.0],
  RF: [42.0, 0, -74.0],
};

export function classifyGroundSurface(pos: Vec3, warningTrackStartRadius = 92): SurfaceZone {
  const distHome = Math.hypot(pos[0], pos[2]);
  if (distHome >= warningTrackStartRadius) return 'warning_track';
  const distMound = vec3Distance([pos[0], 0, pos[2]], [0, 0, DIAMOND_METERS.moundRubberZ]);
  // Skinned red-clay infield arc (~28.9m / 95ft from mound rubber) + base cutouts/paths
  if (distMound <= 28.95 && distHome >= 3.5) {
    const insideGrassCutout =
      distHome > 11.0 &&
      distMound > 2.8 &&
      Math.abs(pos[0]) < Math.abs(pos[2]) * 0.72 &&
      distHome < 25.0;
    return insideGrassCutout ? 'outfield_bermuda' : 'infield_red_clay';
  }
  if (distHome < 4.0) return 'infield_red_clay';
  return 'outfield_bermuda';
}

export function computeSurfaceBounce(
  vel: Vec3,
  zone: SurfaceZone,
  clayRoughness: number,
  rng: SeededRng,
): { vel: Vec3; isBadHop: boolean } {
  if (zone === 'infield_red_clay') {
    const hopRoll = rng.next();
    const isBadHop = hopRoll < 0.24 * clayRoughness + 0.05;
    const maxAngleRad = ((isBadHop ? 12 : 4.5) * clayRoughness * Math.PI) / 180;
    const yaw = (rng.next() * 2 - 1) * maxAngleRad;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const vx = vel[0] * 0.78;
    const vz = vel[2] * 0.78;
    const rotX = vx * cos - vz * sin;
    const rotZ = vx * sin + vz * cos;
    const vertBoost = isBadHop ? 0.56 + rng.next() * 0.16 : 0.42;
    return {
      vel: [rotX, Math.abs(vel[1]) * vertBoost, rotZ],
      isBadHop,
    };
  }

  if (zone === 'warning_track') {
    return { vel: [vel[0] * 0.7, Math.abs(vel[1]) * 0.36, vel[2] * 0.7], isBadHop: false };
  }

  // Mowed Bermuda grass deadens bounce cleanly
  const slightYaw = ((rng.next() * 2 - 1) * 1.8 * Math.PI) / 180;
  const cos = Math.cos(slightYaw);
  const sin = Math.sin(slightYaw);
  return {
    vel: [
      (vel[0] * cos - vel[2] * sin) * 0.68,
      Math.abs(vel[1]) * 0.31,
      (vel[0] * sin + vel[2] * cos) * 0.68,
    ],
    isBadHop: false,
  };
}

export function resolveFielderAttempt(
  handsRating: number,
  ballSpeedMps: number,
  isBadHop: boolean,
  rng: SeededRng,
): FieldingGloveOutcome {
  const speedStress = Math.max(0, (ballSpeedMps - 22) * 0.012);
  const hopPenalty = isBadHop ? 0.18 : 0.02;
  const skillShield = (handsRating / 100) * 0.24;
  const errorProb = Math.max(0.012, Math.min(0.42, 0.11 + speedStress + hopPenalty - skillShield));
  const roll = rng.next();
  if (roll < errorProb * 0.55) return 'booted_error';
  if (roll < errorProb) return 'chest_knockdown';
  return 'clean_scoop';
}

export function computeThrowArrivalSec(
  fromPos: Vec3,
  targetBase: keyof typeof BASE_POSITIONS,
  armStrengthRating: number,
  armAccuracyRating: number,
  meterQuality: number, // 0..1 (1 = green release)
  rng: SeededRng,
): { flightTimeSec: number; isWildThrow: boolean } {
  const dest = BASE_POSITIONS[targetBase];
  const dist = vec3Distance(fromPos, dest);
  const throwMps = 27.5 + (armStrengthRating / 100) * 12.5;
  const flightTimeSec = dist / throwMps + 0.38; // includes glove-to-hand transfer
  const wildChance = Math.max(
    0.008,
    (1 - armAccuracyRating / 100) * 0.14 + (1 - meterQuality) * 0.22,
  );
  return {
    flightTimeSec,
    isWildThrow: rng.next() < wildChance,
  };
}
```

Write `src/sim/rules-engine.ts`:
```ts
import { BASE_POSITIONS, DIAMOND_METERS, Vec3, vec3Distance } from './coordinates';
import { ClubDefinition } from './clubs-data';
import {
  DEFAULT_FIELDER_SPOTS,
  FieldingGloveOutcome,
  computeThrowArrivalSec,
  resolveFielderAttempt,
} from './dirt-fielding';
import { FieldPosition, PitchType, RosterPool } from './roster-pool';
import { SeededRng, createSeededRng } from './rng';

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

export class MatchRulesEngine {
  private readonly cfg: MatchRulesConfig;
  private readonly rng: SeededRng;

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
  }

  private get battingClub(): ClubDefinition {
    return this.isTopInning ? this.cfg.awayClub : this.cfg.homeClub;
  }

  private get fieldingClub(): ClubDefinition {
    return this.isTopInning ? this.cfg.homeClub : this.cfg.awayClub;
  }

  get currentBatterIndex(): number {
    const slot = this.isTopInning ? this.awayLineupSlot : this.homeLineupSlot;
    return this.battingClub.battingOrderIndices[slot % 9]!;
  }

  get currentPitcherIndex(): number {
    return this.fieldingClub.fieldAlignment.P;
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
    const pitchType = aheadInCount ? arsenal[idx]! : arsenal[0]!;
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
      club.fieldAlignment.P = bullpenRosterIndex;
    }
  }

  recordCalledPitch(isStrike: boolean): PlayOutcomeEvent {
    const batterIndex = this.currentBatterIndex;
    const pitcherIndex = this.currentPitcherIndex;
    if (isStrike) {
      this.strikes++;
      if (this.strikes >= 3) {
        this.cfg.pool.atBats[batterIndex] = (this.cfg.pool.atBats[batterIndex] ?? 0) + 1;
        this.cfg.pool.strikeoutsRecorded[pitcherIndex] = (this.cfg.pool.strikeoutsRecorded[pitcherIndex] ?? 0) + 1;
        return this.commitOuts('strikeout_looking', 1, 'Called strike three on the corner.');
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
    const batterIndex = this.currentBatterIndex;
    const pitcherIndex = this.currentPitcherIndex;
    this.strikes++;
    if (this.strikes >= 3 || (isBuntFoul && this.strikes >= 3)) {
      this.cfg.pool.atBats[batterIndex] = (this.cfg.pool.atBats[batterIndex] ?? 0) + 1;
      this.cfg.pool.strikeoutsRecorded[pitcherIndex] = (this.cfg.pool.strikeoutsRecorded[pitcherIndex] ?? 0) + 1;
      return this.commitOuts('strikeout_swinging', 1, 'Swung through it for strike three.');
    }
    return this.emitSimple('swinging_strike', 'Swinging strike.');
  }

  recordFoulBall(isBunt: boolean): PlayOutcomeEvent {
    if (isBunt && this.strikes >= 2) {
      return this.recordSwingingStrike(true);
    }
    if (this.strikes < 2) {
      this.strikes++;
    }
    return this.emitSimple('foul_ball', 'Fouled back into the screen.');
  }

  resolveBattedBallPlay(summary: BattedBallLandingSummary): PlayOutcomeEvent {
    const batterIdx = this.currentBatterIndex;
    const pitcherIdx = this.currentPitcherIndex;
    const distMeters = Math.hypot(summary.landingSpot[0], summary.landingSpot[2]);
    const distFeet = Math.round(distMeters / 0.3048);

    // Fair/foul check: foul lines run at 45° (+X = -Z and -X = -Z for Z <= 0)
    const isFoul = summary.landingSpot[2] > 0 || Math.abs(summary.landingSpot[0]) > Math.abs(summary.landingSpot[2]);
    if (isFoul && !summary.isOverFence) {
      return this.recordFoulBall(false);
    }
    if (isFoul && summary.isOverFence) {
      return this.recordFoulBall(false);
    }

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
      this.derbyOutsRemaining = Math.max(0, this.derbyOutsRemaining - 1);
      if (this.derbyOutsRemaining === 0) this.isGameOver = true;
      return this.emitSimple('fly_out', `Derby out (${this.derbyOutsRemaining} left).`);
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
    const fielderIdx = this.fieldingClub.fieldAlignment[nearest.pos];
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

    if (
      gloveResult === 'clean_scoop' &&
      this.outs < 2 &&
      this.bases.first !== null &&
      ['SS', '2B', '3B', 'P'].includes(nearest.pos) &&
      summary.exitVelocityMph >= 82
    ) {
      this.bases.first = null;
      return this.commitOuts('double_play', 2, `Twin killing turned via ${nearest.pos}!`, nearest.pos);
    }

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
    if (totalDefenseSec <= batterToFirstSec) {
      return this.commitOuts('ground_out', 1, `Retired ${nearest.pos}-3 at first.`, nearest.pos);
    }
    return this.advanceHit('bad_hop_single', 1, batterIdx, nearest.pos, summary, distFeet);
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
```

- [ ] **Step 4: Run `rules-engine.test.ts` and verify PASS**

Run: `npx vitest run tests/sim/rules-engine.test.ts`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Commit Task 5**

```powershell
git add src/sim/dirt-fielding.ts src/sim/rules-engine.ts tests/sim/rules-engine.test.ts
git commit -m "feat(sim): add red-clay bad-hop fielding, throw accuracy, and regulation 9-inning rules"
```

---

### Task 6: Adaptive GPU `QualityManager`, WebGL Context Recovery & CC0/Procedural PBR Surface Pipeline

**Owner:** Gemini 4 Carbon  
**Files:**
- Create: `src/render/quality-manager.ts`
- Create: `src/render/textures/pbr-surfaces.ts`
- Create: `scripts/fetch-cc0-textures.mjs`
- Test: `tests/render/quality-manager.test.ts`

- [ ] **Step 1: Write the failing GPU quality & PBR texture test (`tests/render/quality-manager.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import {
  QUALITY_PRESETS,
  attachWebGlContextRecovery,
  chooseInitialQualityPreset,
} from '../../src/render/quality-manager';
import { createPbrSurfaceSet } from '../../src/render/textures/pbr-surfaces';

describe('Hardware-Adaptive GPU Quality Presets & PBR Surface Generator', () => {
  it('selects integrated preset on Intel UHD Graphics 605 / SwiftShader and ultra on discrete RTX/Radeon GPUs', () => {
    expect(chooseInitialQualityPreset('ANGLE (Intel, Intel(R) UHD Graphics 605 Direct3D11)')).toBe(
      'integrated',
    );
    expect(chooseInitialQualityPreset('Google SwiftShader')).toBe('integrated');
    expect(chooseInitialQualityPreset('AMD Custom GPU 0405 (Steam Deck)')).toBe('balanced');
    expect(chooseInitialQualityPreset('NVIDIA GeForce RTX 4070')).toBe('ultra');

    expect(QUALITY_PRESETS.integrated.pixelRatioCap).toBe(1.0);
    expect(QUALITY_PRESETS.integrated.realtimeShadows).toBe(false);
    expect(QUALITY_PRESETS.ultra.shadowMapSize).toBe(2048);
  });

  it('prevents default crash on webglcontextlost and invokes restore callback cleanly', () => {
    const fakeCanvas = new EventTarget() as HTMLCanvasElement;
    let paused = false;
    let restored = false;
    attachWebGlContextRecovery(
      fakeCanvas,
      () => {
        paused = true;
      },
      () => {
        restored = true;
      },
    );

    const lostEv = new Event('webglcontextlost', { cancelable: true });
    fakeCanvas.dispatchEvent(lostEv);
    expect(lostEv.defaultPrevented).toBe(true);
    expect(paused).toBe(true);

    fakeCanvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(restored).toBe(true);
  });

  it('generates tileable albedo, tangent-space normal, and roughness DataTextures offline without network errors', () => {
    const surfaces = createPbrSurfaceSet(64);
    expect(surfaces.redClay.map.image.width).toBe(64);
    expect(surfaces.redClay.normalMap.image.height).toBe(64);
    expect(surfaces.bermudaGrass.roughnessMap.image.data.length).toBe(64 * 64 * 4);
    expect(surfaces.corrugatedTin.metalness).toBeGreaterThan(0.5);
  });
});
```

- [ ] **Step 2: Run `quality-manager.test.ts` to verify it fails**

Run: `npx vitest run tests/render/quality-manager.test.ts --environment jsdom`
Expected: FAIL (`Cannot find module '../../src/render/quality-manager'`).

- [ ] **Step 3: Implement `src/render/quality-manager.ts`, `src/render/textures/pbr-surfaces.ts`, and `scripts/fetch-cc0-textures.mjs`**

Write `src/render/quality-manager.ts`:
```ts
export type QualityPresetName = 'integrated' | 'balanced' | 'ultra';

export interface QualityPresetConfig {
  name: QualityPresetName;
  label: string;
  pixelRatioCap: number;
  realtimeShadows: boolean;
  shadowMapSize: number;
  crowdMode: 'billboard_atlas' | 'instanced_low' | 'instanced_high';
  crowdCount: number;
  dustParticles: boolean;
  floodlightVolumetrics: boolean;
  textureSize: number;
}

export const QUALITY_PRESETS: Record<QualityPresetName, QualityPresetConfig> = {
  integrated: {
    name: 'integrated',
    label: 'Integrated GPU (60 FPS Low-VRAM)',
    pixelRatioCap: 1.0,
    realtimeShadows: false,
    shadowMapSize: 512,
    crowdMode: 'billboard_atlas',
    crowdCount: 120,
    dustParticles: false,
    floodlightVolumetrics: false,
    textureSize: 256,
  },
  balanced: {
    name: 'balanced',
    label: 'Balanced (Steam Deck / Mid-Range)',
    pixelRatioCap: 1.5,
    realtimeShadows: true,
    shadowMapSize: 1024,
    crowdMode: 'instanced_low',
    crowdCount: 320,
    dustParticles: true,
    floodlightVolumetrics: false,
    textureSize: 512,
  },
  ultra: {
    name: 'ultra',
    label: 'Ultra (Desktop GPU / Showcase)',
    pixelRatioCap: 2.0,
    realtimeShadows: true,
    shadowMapSize: 2048,
    crowdMode: 'instanced_high',
    crowdCount: 750,
    dustParticles: true,
    floodlightVolumetrics: true,
    textureSize: 512,
  },
};

export function chooseInitialQualityPreset(unmaskedRenderer: string): QualityPresetName {
  const r = unmaskedRenderer.toLowerCase();
  if (
    r.includes('uhd graphics') ||
    r.includes('hd graphics') ||
    r.includes('pentium') ||
    r.includes('celeron') ||
    r.includes('swiftshader') ||
    r.includes('llvmpipe') ||
    r.includes('basic render')
  ) {
    return 'integrated';
  }
  if (r.includes('steam deck') || r.includes('custom gpu 0405') || r.includes('iris') || r.includes('radeon graphics')) {
    return 'balanced';
  }
  return 'ultra';
}

export function detectRendererString(gl: WebGLRenderingContext | WebGL2RenderingContext | null): string {
  if (!gl) return 'Intel UHD Graphics 605';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) {
    const str = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
    if (typeof str === 'string' && str.length > 0) return str;
  }
  return String(gl.getParameter(gl.RENDERER) ?? 'Unknown WebGL');
}

export function attachWebGlContextRecovery(
  canvas: HTMLCanvasElement,
  onLost: () => void,
  onRestored: () => void,
): () => void {
  const handleLost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  const handleRestored = () => {
    onRestored();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);
  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}
```

Write `src/render/textures/pbr-surfaces.ts`:
```ts
import * as THREE from 'three';

export interface PbrMaterialMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  roughness: number;
  metalness: number;
}

export interface PbrSurfaceSet {
  redClay: PbrMaterialMaps;
  bermudaGrass: PbrMaterialMaps;
  weatheredTimber: PbrMaterialMaps;
  corrugatedTin: PbrMaterialMaps;
}

function hash2d(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileableNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x) % period;
  const y0 = Math.floor(y) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const sx = x - Math.floor(x);
  const sy = y - Math.floor(y);
  const ux = sx * sx * (3 - 2 * sx);
  const uy = sy * sy * (3 - 2 * sy);

  const n00 = hash2d(x0, y0, seed);
  const n10 = hash2d(x1, y0, seed);
  const n01 = hash2d(x0, y1, seed);
  const n11 = hash2d(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function fbm(u: number, v: number, basePeriod: number, seed: number): number {
  return (
    tileableNoise(u, v, basePeriod, seed) * 0.55 +
    tileableNoise(u, v, basePeriod * 2, seed + 17) * 0.3 +
    tileableNoise(u, v, basePeriod * 4, seed + 43) * 0.15
  );
}

function buildSurfaceMaps(
  size: number,
  heightFn: (u: number, v: number) => number,
  colorFn: (u: number, v: number, h: number) => [number, number, number],
  roughFn: (h: number) => number,
  normalStrength: number,
  roughness: number,
  metalness: number,
  repeat: number,
): PbrMaterialMaps {
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const h = heightFn(u, v);
      const idx = y * size + x;
      heights[idx] = h;
      const [r, g, b] = colorFn(u, v, h);
      albedo[idx * 4] = r;
      albedo[idx * 4 + 1] = g;
      albedo[idx * 4 + 2] = b;
      albedo[idx * 4 + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(roughFn(h) * 255)));
      rough[idx * 4] = rv;
      rough[idx * 4 + 1] = rv;
      rough[idx * 4 + 2] = rv;
      rough[idx * 4 + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const hL = heights[y * size + ((x - 1 + size) % size)]!;
      const hR = heights[y * size + ((x + 1) % size)]!;
      const hD = heights[((y - 1 + size) % size) * size + x]!;
      const hU = heights[((y + 1) % size) * size + x]!;
      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const len = Math.hypot(dx, dy, 1);
      normal[idx * 4] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      normal[idx * 4 + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      normal[idx * 4 + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      normal[idx * 4 + 3] = 255;
    }
  }

  const wrapCfg = (tex: THREE.DataTexture, isSrgb: boolean) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrapCfg(new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat), true),
    normalMap: wrapCfg(new THREE.DataTexture(normal, size, size, THREE.RGBAFormat), false),
    roughnessMap: wrapCfg(new THREE.DataTexture(rough, size, size, THREE.RGBAFormat), false),
    roughness,
    metalness,
  };
}

export function createPbrSurfaceSet(size = 256): PbrSurfaceSet {
  const redClay = buildSurfaceMaps(
    size,
    (u, v) => {
      const base = fbm(u, v, 8, 101);
      const pebbles = hash2d(Math.floor(u * size), Math.floor(v * size), 991) > 0.965 ? 0.25 : 0;
      return Math.min(1, base + pebbles);
    },
    (_u, _v, h) => [
      Math.round(138 + h * 44),
      Math.round(62 + h * 26),
      Math.round(39 + h * 18),
    ],
    (h) => 0.82 + (1 - h) * 0.14,
    2.6,
    0.9,
    0.02,
    18,
  );

  const bermudaGrass = buildSurfaceMaps(
    size,
    (u, v) => {
      const mowStripe = Math.sin(u * Math.PI * 4) > 0 ? 0.08 : -0.08;
      return Math.max(0, Math.min(1, fbm(u, v, 16, 202) + mowStripe));
    },
    (u, _v, h) => {
      const stripeBoost = Math.sin(u * Math.PI * 4) > 0 ? 12 : -8;
      return [
        Math.round(46 + h * 24 + stripeBoost * 0.5),
        Math.round(86 + h * 36 + stripeBoost),
        Math.round(36 + h * 16),
      ];
    },
    (h) => 0.76 + (1 - h) * 0.16,
    1.8,
    0.84,
    0.0,
    22,
  );

  const weatheredTimber = buildSurfaceMaps(
    size,
    (u, v) => {
      const plankSeam = (v * 8) % 1 < 0.04 ? 0.15 : 0.75;
      return plankSeam * (0.65 + fbm(u * 0.5, v * 4, 8, 303) * 0.35);
    },
    (_u, _v, h) => [
      Math.round(34 + h * 26),
      Math.round(62 + h * 32),
      Math.round(41 + h * 22),
    ],
    (h) => 0.8 + (1 - h) * 0.15,
    3.2,
    0.88,
    0.04,
    6,
  );

  const corrugatedTin = buildSurfaceMaps(
    size,
    (u, v) => 0.5 + 0.42 * Math.sin(u * Math.PI * 24) + fbm(u, v, 12, 404) * 0.08,
    (u, v, h) => {
      const rust = fbm(u, v, 6, 808) > 0.66 ? 1 : 0;
      return rust
        ? [Math.round(118 + h * 22), Math.round(64 + h * 14), Math.round(46 + h * 10)]
        : [Math.round(108 + h * 38), Math.round(114 + h * 38), Math.round(120 + h * 40)];
    },
    (h) => 0.42 + (1 - h) * 0.25,
    4.0,
    0.52,
    0.68,
    8,
  );

  return { redClay, bermudaGrass, weatheredTimber, corrugatedTin };
}
```

Write `scripts/fetch-cc0-textures.mjs`:
```js
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TARGET_DIR = path.resolve('public/assets/textures');
const SLUGS = ['red_laterite_soil_stones', 'aerial_grass_rock', 'weathered_planks'];
const HEADERS = { 'User-Agent': 'RedDirtAssetPipeline/1.0 (Blendly.Tech)' };

async function main() {
  await mkdir(TARGET_DIR, { recursive: true });
  for (const slug of SLUGS) {
    const res = await fetch(`https://api.polyhaven.com/files/${slug}`, { headers: HEADERS });
    if (!res.ok) throw new Error(`Poly Haven lookup failed for ${slug}: ${res.status}`);
    const data = await res.json();
    const diffuseUrl = data?.Diffuse?.['1k']?.jpg?.url;
    if (diffuseUrl) {
      const imgRes = await fetch(diffuseUrl, { headers: HEADERS });
      const buf = Buffer.from(await imgRes.arrayBuffer());
      await writeFile(path.join(TARGET_DIR, `${slug}_diff_1k.jpg`), buf);
      console.log(`Saved CC0 texture: ${slug}_diff_1k.jpg`);
    }
  }
}

main().catch((err) => {
  console.warn('[CC0 Texture Fetch] Using built-in procedural PBR DataTextures:', err.message);
});
```

- [ ] **Step 4: Run `quality-manager.test.ts` and verify PASS**

Run: `npx vitest run tests/render/quality-manager.test.ts --environment jsdom`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Commit Task 6**

```powershell
git add src/render/quality-manager.ts src/render/textures/pbr-surfaces.ts scripts/fetch-cc0-textures.mjs tests/render/quality-manager.test.ts
git commit -m "feat(render): add GPU presets for Intel UHD 605 up to Ultra and PBR surface maps"
```

---

### Task 7: Anatomically Realistic `1:7.7` Skinned 3D Athlete Rig (`mixamorig`), Equipment & Uniform Dirt Shader

**Owner:** Gemini 4 Carbon  
**Files:**
- Create: `src/render/athlete-rig.ts`
- Test: `tests/render/athlete-rig.test.ts`

- [ ] **Step 1: Write the failing `1:7.7` athlete rig & proportion-guard test (`tests/render/athlete-rig.test.ts`)**

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyUniformDirtWear,
  createAthleteRig,
  verifyRealisticProportions,
} from '../../src/render/athlete-rig';

describe('Anatomically Realistic 1:7.7 Skinned Ballplayer Rig & Proportion Guard', () => {
  it('constructs a 19-bone mixamorig SkinnedMesh with realistic 1:7.5-1:8 head-to-body ratio (~0.129)', () => {
    const rig = createAthleteRig({
      heightMeters: 1.85,
      jerseyHex: '#f2ede2',
      trimHex: '#8c2318',
      skinHex: '#d19c78',
      jerseyNumber: 25,
      role: 'batter',
      throws: 'R',
    });

    rig.root.updateMatrixWorld(true);
    const ratio = verifyRealisticProportions(rig.root);
    expect(ratio).toBeGreaterThan(0.115);
    expect(ratio).toBeLessThanOrEqual(0.145);
    expect(rig.skinnedMesh.isSkinnedMesh).toBe(true);
    expect(rig.skeleton.bones.length).toBeGreaterThanOrEqual(19);
    expect(rig.clips.map((c) => c.name)).toEqual(
      expect.arrayContaining(['idle_ready', 'pitch_delivery', 'bat_swing', 'grounder_scoop', 'sprint', 'dirt_slide']),
    );
  });

  it('rejects bobblehead / exaggerated head proportions > 0.155 with a hard error', () => {
    const rig = createAthleteRig({
      heightMeters: 1.84,
      jerseyHex: '#ffffff',
      trimHex: '#1f3247',
      skinHex: '#b87d56',
      jerseyNumber: 9,
      role: 'fielder',
      throws: 'R',
    });
    const headEnd = rig.root.getObjectByName('mixamorigHeadTop_End')!;
    headEnd.position.y *= 2.2; // Simulate forbidden bobblehead scaling
    rig.root.updateMatrixWorld(true);

    expect(() => verifyRealisticProportions(rig.root)).toThrow(/Exaggerated head ratio/i);
  });

  it('accumulates progressive uRedClayStain wear on uniform material', () => {
    const rig = createAthleteRig({
      heightMeters: 1.82,
      jerseyHex: '#d8dce0',
      trimHex: '#c45a28',
      skinHex: '#8d5838',
      jerseyNumber: 6,
      role: 'fielder',
      throws: 'R',
    });
    applyUniformDirtWear(rig, 0.45);
    expect(rig.uniformState.redClayStain).toBeCloseTo(0.45, 4);
    const dummyScene = new THREE.Scene();
    dummyScene.add(rig.root);
    rig.setAnimation('sprint', 0.25);
    expect(rig.activeClipName).toBe('sprint');
  });
});
```

- [ ] **Step 2: Run `athlete-rig.test.ts` to verify it fails**

Run: `npx vitest run tests/render/athlete-rig.test.ts --environment jsdom`
Expected: FAIL (`Cannot find module '../../src/render/athlete-rig'`).

- [ ] **Step 3: Implement `src/render/athlete-rig.ts`**

```ts
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type AthleteAnimName =
  | 'idle_ready'
  | 'pitch_windup'
  | 'pitch_delivery'
  | 'bat_stance'
  | 'bat_swing'
  | 'grounder_scoop'
  | 'overhand_throw'
  | 'sprint'
  | 'dirt_slide';

export interface AthleteRigOptions {
  heightMeters: number;
  jerseyHex: string;
  trimHex: string;
  skinHex: string;
  jerseyNumber: number;
  role: 'pitcher' | 'batter' | 'catcher' | 'fielder' | 'runner';
  throws: 'R' | 'L';
  externalTemplate?: THREE.Object3D;
}

export interface AthleteRigInstance {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  uniformMaterial: THREE.MeshStandardMaterial;
  uniformState: { redClayStain: number };
  activeClipName: AthleteAnimName;
  batProp: THREE.Object3D;
  gloveProp: THREE.Object3D;
  setRoleEquipment(role: AthleteRigOptions['role']): void;
  setAnimation(name: AthleteAnimName, fadeSec?: number): void;
  update(dt: number): void;
}

const BONE_INDICES = {
  hips: 0,
  spine: 1,
  spine1: 2,
  neck: 3,
  head: 4,
  headEnd: 5,
  leftShoulder: 6,
  leftArm: 7,
  leftForeArm: 8,
  leftHand: 9,
  rightShoulder: 10,
  rightArm: 11,
  rightForeArm: 12,
  rightHand: 13,
  leftUpLeg: 14,
  leftLeg: 15,
  leftFoot: 16,
  rightUpLeg: 17,
  rightLeg: 18,
  rightFoot: 19,
} as const;

export function verifyRealisticProportions(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const headTop = root.getObjectByName('mixamorigHeadTop_End');
  const neck = root.getObjectByName('mixamorigNeck');
  const leftFoot = root.getObjectByName('mixamorigLeftFoot');
  if (!headTop || !neck) {
    throw new Error('Missing mixamorigHeadTop_End or mixamorigNeck bones on athlete rig');
  }
  const pTop = headTop.getWorldPosition(new THREE.Vector3());
  const pNeck = neck.getWorldPosition(new THREE.Vector3());
  const pFoot = leftFoot
    ? leftFoot.getWorldPosition(new THREE.Vector3())
    : root.getWorldPosition(new THREE.Vector3());

  const headMeters = pTop.distanceTo(pNeck);
  const totalHeight = Math.max(0.5, pTop.y - (pFoot.y - 0.06));
  const ratio = headMeters / totalHeight; // True 1:7.5 - 1:8 human anatomy = 0.125..0.133
  if (ratio > 0.155 || ratio < 0.095) {
    throw new Error(
      `Exaggerated head ratio (${ratio.toFixed(3)}) outside realistic 1:7.5-1:8 ballplayer bounds`,
    );
  }
  return ratio;
}

function tagPartGeometry(
  geo: THREE.BufferGeometry,
  boneA: number,
  boneB: number,
  colorRgb: [number, number, number],
  zoneTag: number, // 0 = jersey, 1 = pants, 2 = trim/socks, 3 = skin, 4 = cleats
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  nonIdx.deleteAttribute('uv');
  const pos = nonIdx.getAttribute('position');
  const count = pos.count;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(1e-4, maxY - minY);

  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const colors = new Float32Array(count * 3);
  const stainZone = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const t = (pos.getY(i) - minY) / span;
    const wB = boneA === boneB ? 0 : Math.max(0, Math.min(1, t));
    const wA = 1 - wB;
    skinIndices[i * 4] = boneA;
    skinIndices[i * 4 + 1] = boneB;
    skinWeights[i * 4] = wA;
    skinWeights[i * 4 + 1] = wB;

    colors[i * 3] = colorRgb[0];
    colors[i * 3 + 1] = colorRgb[1];
    colors[i * 3 + 2] = colorRgb[2];
    stainZone[i] = zoneTag === 1 || zoneTag === 0 ? 1.0 : 0.15;
  }

  nonIdx.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  nonIdx.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  nonIdx.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  nonIdx.setAttribute('aDirtReceptivity', new THREE.Float32BufferAttribute(stainZone, 1));
  return nonIdx;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function buildMixamorigBones(s: number): { bones: THREE.Bone[]; rootBone: THREE.Bone } {
  const mk = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x * s, y * s, z * s);
    if (parent) parent.add(b);
    return b;
  };

  // Canonical 1.84m reference frame scaled by s = heightMeters / 1.84
  // Neck at y=1.592, HeadTop at y=1.830 -> head span = 0.238m (0.238 / 1.84 = 0.1293 = 1:7.73!)
  const hips = mk('mixamorigHips', 0, 0.98, 0);
  const spine = mk('mixamorigSpine', 0, 0.16, 0, hips);
  const spine1 = mk('mixamorigSpine1', 0, 0.22, 0, spine);
  const neck = mk('mixamorigNeck', 0, 0.232, 0, spine1);
  const head = mk('mixamorigHead', 0, 0.068, 0, neck);
  const headEnd = mk('mixamorigHeadTop_End', 0, 0.17, 0, head);

  const lShoulder = mk('mixamorigLeftShoulder', 0.07, 0.19, 0, spine1);
  const lArm = mk('mixamorigLeftArm', 0.13, 0.0, 0, lShoulder);
  const lForeArm = mk('mixamorigLeftForeArm', 0.28, 0, 0, lArm);
  const lHand = mk('mixamorigLeftHand', 0.26, 0, 0, lForeArm);

  const rShoulder = mk('mixamorigRightShoulder', -0.07, 0.19, 0, spine1);
  const rArm = mk('mixamorigRightArm', -0.13, 0.0, 0, rShoulder);
  const rForeArm = mk('mixamorigRightForeArm', -0.28, 0, 0, rArm);
  const rHand = mk('mixamorigRightHand', -0.26, 0, 0, rForeArm);

  const lUpLeg = mk('mixamorigLeftUpLeg', 0.105, -0.05, 0, hips);
  const lLeg = mk('mixamorigLeftLeg', 0, -0.44, 0, lUpLeg);
  const lFoot = mk('mixamorigLeftFoot', 0, -0.43, 0.03, lLeg);

  const rUpLeg = mk('mixamorigRightUpLeg', -0.105, -0.05, 0, hips);
  const rLeg = mk('mixamorigRightLeg', 0, -0.44, 0, rUpLeg);
  const rFoot = mk('mixamorigRightFoot', 0, -0.43, 0.03, rLeg);

  return {
    rootBone: hips,
    bones: [
      hips, spine, spine1, neck, head, headEnd,
      lShoulder, lArm, lForeArm, lHand,
      rShoulder, rArm, rForeArm, rHand,
      lUpLeg, lLeg, lFoot,
      rUpLeg, rLeg, rFoot,
    ],
  };
}

function buildUniformedAthleteGeometry(
  s: number,
  jerseyRgb: [number, number, number],
  pantsRgb: [number, number, number],
  trimRgb: [number, number, number],
  skinRgb: [number, number, number],
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Pelvis / belted baseball trousers waist
  const pelvis = new THREE.CylinderGeometry(0.155 * s, 0.148 * s, 0.18 * s, 12);
  pelvis.scale(1.08, 1, 0.76);
  pelvis.translate(0, 0.98 * s, 0);
  parts.push(tagPartGeometry(pelvis, BONE_INDICES.hips, BONE_INDICES.spine, pantsRgb, 1));

  // Leather belt
  const belt = new THREE.CylinderGeometry(0.16 * s, 0.16 * s, 0.035 * s, 12);
  belt.scale(1.09, 1, 0.77);
  belt.translate(0, 1.06 * s, 0);
  parts.push(tagPartGeometry(belt, BONE_INDICES.hips, BONE_INDICES.hips, [0.12, 0.09, 0.07], 4));

  // Athletic buttoned baseball jersey torso (broad shoulders, tapered waist)
  const chest = new THREE.CylinderGeometry(0.205 * s, 0.158 * s, 0.50 * s, 14);
  chest.scale(1.06, 1, 0.72);
  chest.translate(0, 1.32 * s, 0);
  parts.push(tagPartGeometry(chest, BONE_INDICES.spine, BONE_INDICES.spine1, jerseyRgb, 0));

  // Muscular neck + realistically proportioned oval head (0.205m cranium height -> 1:7.73 with neck)
  const neckGeo = new THREE.CylinderGeometry(0.056 * s, 0.066 * s, 0.10 * s, 10);
  neckGeo.translate(0, 1.615 * s, 0);
  parts.push(tagPartGeometry(neckGeo, BONE_INDICES.neck, BONE_INDICES.head, skinRgb, 3));

  const headGeo = new THREE.SphereGeometry(0.096 * s, 14, 12);
  headGeo.scale(0.88, 1.08, 0.95); // Natural human skull & jaw aspect — NEVER spherical bobblehead
  headGeo.translate(0, 1.732 * s, 0.008 * s);
  parts.push(tagPartGeometry(headGeo, BONE_INDICES.head, BONE_INDICES.head, skinRgb, 3));

  // Arms: short-sleeve jersey deltoid + exposed athletic forearm + hands
  for (const side of [1, -1] as const) {
    const armIdx = side === 1 ? BONE_INDICES.leftArm : BONE_INDICES.rightArm;
    const foreIdx = side === 1 ? BONE_INDICES.leftForeArm : BONE_INDICES.rightForeArm;
    const handIdx = side === 1 ? BONE_INDICES.leftHand : BONE_INDICES.rightHand;

    const sleeve = new THREE.CylinderGeometry(0.058 * s, 0.068 * s, 0.24 * s, 10);
    sleeve.rotateZ(Math.PI / 2);
    sleeve.translate(side * 0.31 * s, 1.55 * s, 0);
    parts.push(tagPartGeometry(sleeve, armIdx, armIdx, jerseyRgb, 0));

    const forearm = new THREE.CylinderGeometry(0.040 * s, 0.050 * s, 0.26 * s, 10);
    forearm.rotateZ(Math.PI / 2);
    forearm.translate(side * 0.59 * s, 1.55 * s, 0);
    parts.push(tagPartGeometry(forearm, foreIdx, foreIdx, skinRgb, 3));

    const hand = new THREE.BoxGeometry(0.08 * s, 0.038 * s, 0.068 * s);
    hand.translate(side * 0.76 * s, 1.55 * s, 0);
    parts.push(tagPartGeometry(hand, handIdx, handIdx, skinRgb, 3));
  }

  // Legs: tailored baseball pants to below knee + team-color stirrup socks + black cleats
  for (const side of [1, -1] as const) {
    const upIdx = side === 1 ? BONE_INDICES.leftUpLeg : BONE_INDICES.rightUpLeg;
    const loIdx = side === 1 ? BONE_INDICES.leftLeg : BONE_INDICES.rightLeg;
    const ftIdx = side === 1 ? BONE_INDICES.leftFoot : BONE_INDICES.rightFoot;
    const x = side * 0.105 * s;

    const thigh = new THREE.CylinderGeometry(0.084 * s, 0.068 * s, 0.44 * s, 10);
    thigh.translate(x, 0.71 * s, 0);
    parts.push(tagPartGeometry(thigh, upIdx, loIdx, pantsRgb, 1));

    const calfSock = new THREE.CylinderGeometry(0.062 * s, 0.044 * s, 0.40 * s, 10);
    calfSock.translate(x, 0.29 * s, 0);
    parts.push(tagPartGeometry(calfSock, loIdx, ftIdx, trimRgb, 2));

    const cleat = new THREE.BoxGeometry(0.088 * s, 0.065 * s, 0.22 * s);
    cleat.translate(x, 0.035 * s, 0.045 * s);
    parts.push(tagPartGeometry(cleat, ftIdx, ftIdx, [0.08, 0.08, 0.09], 4));
  }

  return mergeGeometries(parts, false)!;
}

function createUniformMaterial(): {
  material: THREE.MeshStandardMaterial;
  state: { redClayStain: number };
} {
  const state = { redClayStain: 0 };
  const stainUniform = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.03,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRedClayStain = stainUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aDirtReceptivity;\nvarying float vDirtReceptivity;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDirtReceptivity = aDirtReceptivity;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uRedClayStain;\nvarying float vDirtReceptivity;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float clayFactor = clamp(uRedClayStain * vDirtReceptivity, 0.0, 0.85);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.20, 0.11), clayFactor);`,
      );
  };
  material.userData.stainUniform = stainUniform;
  return { material, state };
}

function createBaseballEquipment(s: number, trimHex: string): {
  cap: THREE.Group;
  helmetFlap: THREE.Mesh;
  catcherMask: THREE.Mesh;
  bat: THREE.Group;
  glove: THREE.Group;
} {
  const capMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.78 });
  const cap = new THREE.Group();
  const crown = new THREE.SphereGeometry(0.099 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  crown.scale(0.9, 0.92, 0.98);
  const crownMesh = new THREE.Mesh(crown, capMat);
  crownMesh.position.set(0, 0.075 * s, 0.008 * s);
  cap.add(crownMesh);

  const brimGeo = new THREE.CylinderGeometry(0.092 * s, 0.092 * s, 0.012 * s, 12, 1, false, -0.85, 1.7);
  const brimMesh = new THREE.Mesh(brimGeo, capMat);
  brimMesh.position.set(0, 0.078 * s, 0.075 * s);
  brimMesh.rotation.x = 0.14;
  cap.add(brimMesh);

  const helmetFlap = new THREE.Mesh(
    new THREE.BoxGeometry(0.022 * s, 0.075 * s, 0.08 * s),
    new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.35, metalness: 0.15 }),
  );
  helmetFlap.position.set(0.088 * s, 0.03 * s, 0.03 * s);
  cap.add(helmetFlap);

  const catcherMask = new THREE.Mesh(
    new THREE.BoxGeometry(0.15 * s, 0.16 * s, 0.04 * s),
    new THREE.MeshStandardMaterial({ color: '#1b1d20', wireframe: true, metalness: 0.7, roughness: 0.35 }),
  );
  catcherMask.position.set(0, 0.05 * s, 0.105 * s);
  cap.add(catcherMask);

  // Turned Northern White Ash wood bat (34 inches = 0.86m)
  const bat = new THREE.Group();
  const ashMat = new THREE.MeshStandardMaterial({ color: '#cfa670', roughness: 0.44 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.033 * s, 0.014 * s, 0.86 * s, 10), ashMat);
  barrel.position.set(0, 0.38 * s, 0);
  bat.add(barrel);

  // Oiled leather fielding mitt
  const glove = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.68 });
  const pocket = new THREE.Mesh(new THREE.SphereGeometry(0.095 * s, 10, 8), leatherMat);
  pocket.scale.set(0.95, 1.15, 0.52);
  glove.add(pocket);

  return { cap, helmetFlap, catcherMask, bat, glove };
}

function quatTrack(boneName: string, times: number[], eulers: [number, number, number][]): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function buildBaseballAnimationClips(): THREE.AnimationClip[] {
  return [
    new THREE.AnimationClip('idle_ready', 1.6, [
      quatTrack('mixamorigSpine', [0, 0.8, 1.6], [[0.14, 0, 0], [0.18, 0, 0], [0.14, 0, 0]]),
      quatTrack('mixamorigLeftArm', [0, 0.8, 1.6], [[0.2, 0.2, -1.05], [0.24, 0.2, -1.0], [0.2, 0.2, -1.05]]),
      quatTrack('mixamorigRightArm', [0, 0.8, 1.6], [[0.2, -0.2, 1.05], [0.24, -0.2, 1.0], [0.2, -0.2, 1.05]]),
    ]),
    new THREE.AnimationClip('pitch_windup', 0.9, [
      quatTrack('mixamorigLeftUpLeg', [0, 0.45, 0.9], [[0, 0, 0], [-1.15, 0, 0], [-0.2, 0, 0]]),
      quatTrack('mixamorigSpine', [0, 0.45, 0.9], [[0.05, 0, 0], [-0.12, -0.45, 0], [0.2, -0.3, 0]]),
      quatTrack('mixamorigRightArm', [0, 0.45, 0.9], [[0.2, 0, 1.1], [-0.4, -0.5, 0.4], [-0.8, -0.3, -0.3]]),
    ]),
    new THREE.AnimationClip('pitch_delivery', 0.55, [
      quatTrack('mixamorigSpine', [0, 0.25, 0.55], [[0.0, -0.5, 0], [0.35, 0.45, 0], [0.55, 0.55, 0]]),
      quatTrack('mixamorigRightArm', [0, 0.22, 0.55], [[-0.9, -0.4, -0.4], [0.3, 0.4, -0.2], [1.1, 0.5, 0.8]]),
      quatTrack('mixamorigLeftUpLeg', [0, 0.25, 0.55], [[-0.9, 0, 0], [-0.35, 0, 0], [-0.15, 0, 0]]),
    ]),
    new THREE.AnimationClip('bat_stance', 1.4, [
      quatTrack('mixamorigSpine', [0, 0.7, 1.4], [[0.12, -0.35, 0], [0.15, -0.38, 0], [0.12, -0.35, 0]]),
      quatTrack('mixamorigRightArm', [0, 0.7, 1.4], [[0.7, 0.5, 0.4], [0.76, 0.52, 0.36], [0.7, 0.5, 0.4]]),
      quatTrack('mixamorigLeftArm', [0, 0.7, 1.4], [[0.85, -0.55, -0.35], [0.9, -0.58, -0.32], [0.85, -0.55, -0.35]]),
    ]),
    new THREE.AnimationClip('bat_swing', 0.48, [
      quatTrack('mixamorigHips', [0, 0.16, 0.48], [[0, -0.35, 0], [0, 0.65, 0], [0, 0.95, 0]]),
      quatTrack('mixamorigSpine1', [0, 0.18, 0.48], [[0.1, -0.45, 0], [0.05, 0.75, -0.15], [-0.1, 1.15, -0.2]]),
      quatTrack('mixamorigRightArm', [0, 0.18, 0.48], [[0.7, 0.5, 0.4], [0.3, -0.6, 0.1], [0.2, -1.1, 0.3]]),
      quatTrack('mixamorigLeftArm', [0, 0.18, 0.48], [[0.85, -0.55, -0.35], [0.3, 0.4, -0.1], [0.15, 0.9, -0.2]]),
    ]),
    new THREE.AnimationClip('grounder_scoop', 0.5, [
      quatTrack('mixamorigSpine', [0, 0.25, 0.5], [[0.2, 0, 0], [0.92, 0, 0], [0.3, 0, 0]]),
      quatTrack('mixamorigLeftUpLeg', [0, 0.25, 0.5], [[-0.2, 0, 0], [-0.95, 0, -0.15], [-0.25, 0, 0]]),
      quatTrack('mixamorigRightUpLeg', [0, 0.25, 0.5], [[-0.2, 0, 0], [-0.95, 0, 0.15], [-0.25, 0, 0]]),
      quatTrack('mixamorigLeftArm', [0, 0.25, 0.5], [[0.3, 0, -0.9], [1.15, 0, -0.4], [0.4, 0, -0.8]]),
    ]),
    new THREE.AnimationClip('overhand_throw', 0.45, [
      quatTrack('mixamorigSpine1', [0, 0.2, 0.45], [[0, -0.55, 0], [0.25, 0.5, 0], [0.4, 0.65, 0]]),
      quatTrack('mixamorigRightArm', [0, 0.2, 0.45], [[-0.8, -0.3, -0.3], [0.4, 0.3, -0.1], [1.0, 0.4, 0.7]]),
    ]),
    new THREE.AnimationClip('sprint', 0.56, [
      quatTrack('mixamorigSpine', [0, 0.28, 0.56], [[0.24, 0.1, 0], [0.24, -0.1, 0], [0.24, 0.1, 0]]),
      quatTrack('mixamorigLeftUpLeg', [0, 0.28, 0.56], [[-0.85, 0, 0], [0.65, 0, 0], [-0.85, 0, 0]]),
      quatTrack('mixamorigRightUpLeg', [0, 0.28, 0.56], [[0.65, 0, 0], [-0.85, 0, 0], [0.65, 0, 0]]),
      quatTrack('mixamorigLeftArm', [0, 0.28, 0.56], [[0.65, 0, -1.1], [-0.65, 0, -1.1], [0.65, 0, -1.1]]),
      quatTrack('mixamorigRightArm', [0, 0.28, 0.56], [[-0.65, 0, 1.1], [0.65, 0, 1.1], [-0.65, 0, 1.1]]),
    ]),
    new THREE.AnimationClip('dirt_slide', 0.65, [
      quatTrack('mixamorigHips', [0, 0.25, 0.65], [[0, 0, 0], [-1.25, 0, 0], [-1.3, 0, 0]]),
      quatTrack('mixamorigRightLeg', [0, 0.25, 0.65], [[0, 0, 0], [0.95, 0, 0], [0.95, 0, 0]]),
    ]),
  ];
}

export function createAthleteRig(options: AthleteRigOptions): AthleteRigInstance {
  const s = options.heightMeters / 1.84;
  const root = new THREE.Group();
  const { material: uniformMaterial, state: uniformState } = createUniformMaterial();

  let skinnedMesh: THREE.SkinnedMesh;
  let skeleton: THREE.Skeleton;

  if (options.externalTemplate) {
    const cloned = SkeletonUtils.clone(options.externalTemplate);
    root.add(cloned);
    let foundMesh: THREE.SkinnedMesh | null = null;
    cloned.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !foundMesh) {
        foundMesh = obj as THREE.SkinnedMesh;
      }
    });
    if (!foundMesh) throw new Error('External athlete template lacked SkinnedMesh');
    skinnedMesh = foundMesh;
    skeleton = (foundMesh as THREE.SkinnedMesh).skeleton;
  } else {
    const built = buildMixamorigBones(s);
    const pantsHex = options.jerseyHex === '#d8dce0' ? '#cfd4d9' : '#ebe6dc';
    const geo = buildUniformedAthleteGeometry(
      s,
      hexToRgbTuple(options.jerseyHex),
      hexToRgbTuple(pantsHex),
      hexToRgbTuple(options.trimHex),
      hexToRgbTuple(options.skinHex),
    );
    skinnedMesh = new THREE.SkinnedMesh(geo, uniformMaterial);
    skinnedMesh.castShadow = true;
    skinnedMesh.receiveShadow = true;
    skinnedMesh.add(built.rootBone);
    root.add(skinnedMesh);
    root.updateMatrixWorld(true);
    skeleton = new THREE.Skeleton(built.bones);
    skinnedMesh.bind(skeleton);
  }

  // Attach cap, helmet ear-flap, catcher mask, wood bat, and leather glove to bones
  const eq = createBaseballEquipment(s, options.trimHex);
  const headBone = root.getObjectByName('mixamorigHead')!;
  const rightHandBone = root.getObjectByName('mixamorigRightHand')!;
  const leftHandBone = root.getObjectByName('mixamorigLeftHand')!;
  headBone.add(eq.cap);
  (options.throws === 'R' ? rightHandBone : leftHandBone).add(eq.bat);
  (options.throws === 'R' ? leftHandBone : rightHandBone).add(eq.glove);

  // Enforce strict anatomical 1:7.5-1:8 proportion check immediately on creation
  verifyRealisticProportions(root);

  const clips = buildBaseballAnimationClips();
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<AthleteAnimName, THREE.AnimationAction>();
  for (const clip of clips) {
    actions.set(clip.name as AthleteAnimName, mixer.clipAction(clip));
  }

  let currentName: AthleteAnimName = 'idle_ready';
  actions.get('idle_ready')!.play();

  const setRoleEquipment = (role: AthleteRigOptions['role']) => {
    eq.bat.visible = role === 'batter';
    eq.glove.visible = role === 'pitcher' || role === 'catcher' || role === 'fielder';
    eq.helmetFlap.visible = role === 'batter' || role === 'runner';
    eq.catcherMask.visible = role === 'catcher';
  };
  setRoleEquipment(options.role);

  const instance: AthleteRigInstance = {
    root,
    skinnedMesh,
    skeleton,
    mixer,
    clips,
    uniformMaterial,
    uniformState,
    get activeClipName() {
      return currentName;
    },
    batProp: eq.bat,
    gloveProp: eq.glove,
    setRoleEquipment,
    setAnimation(name: AthleteAnimName, fadeSec = 0.15) {
      if (name === currentName) return;
      const prev = actions.get(currentName);
      const next = actions.get(name);
      if (!next) return;
      next.reset().play();
      if (prev) prev.crossFadeTo(next, fadeSec, false);
      currentName = name;
    },
    update(dt: number) {
      mixer.update(dt);
    },
  };
  return instance;
}

export function applyUniformDirtWear(rig: AthleteRigInstance, delta: number): void {
  rig.uniformState.redClayStain = Math.min(1.0, rig.uniformState.redClayStain + Math.max(0, delta));
  const u = rig.uniformMaterial.userData.stainUniform as { value: number } | undefined;
  if (u) u.value = rig.uniformState.redClayStain;
}
```

- [ ] **Step 4: Run `athlete-rig.test.ts` and verify PASS**

Run: `npx vitest run tests/render/athlete-rig.test.ts --environment jsdom`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Commit Task 7**

```powershell
git add src/render/athlete-rig.ts tests/render/athlete-rig.test.ts
git commit -m "feat(render): build 1:7.7 mixamorig skinned ballplayer rig, equipment, and dirt shader"
```

---

### Task 8: Two Realistic 3D Regional Ballparks (*Washita* & *Ironworks*), Broadcast Cameras & `FieldScene`

**Owner:** Gemini 4 Carbon  
**Files:**
- Create: `src/render/stadiums/stadium-types.ts`
- Create: `src/render/stadiums/washita-municipal.ts`
- Create: `src/render/stadiums/ironworks-fairgrounds.ts`
- Create: `src/render/camera-director.ts`
- Create: `src/render/field-scene.ts`
- Test: `tests/render/stadiums.test.ts`

- [ ] **Step 1: Write the failing stadiums & camera-director test (`tests/render/stadiums.test.ts`)**

```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPbrSurfaceSet } from '../../src/render/textures/pbr-surfaces';
import { buildWashitaMunicipal } from '../../src/render/stadiums/washita-municipal';
import { buildIronworksFairgrounds } from '../../src/render/stadiums/ironworks-fairgrounds';
import { CameraDirector } from '../../src/render/camera-director';
import { QUALITY_PRESETS } from '../../src/render/quality-manager';

describe('Regional 3D PBR Ballparks & Broadcast Camera Director', () => {
  it('constructs Washita County Municipal Field (330/402/325 timber wall, clayRoughness 0.65)', () => {
    const pbr = createPbrSurfaceSet(64);
    const washita = buildWashitaMunicipal(pbr, QUALITY_PRESETS.integrated);
    expect(washita.clayRoughness).toBeCloseTo(0.65, 2);

    const lf = washita.getWallAtSprayRad((-45 * Math.PI) / 180);
    const cf = washita.getWallAtSprayRad(0);
    const rf = washita.getWallAtSprayRad((45 * Math.PI) / 180);
    expect(lf.distanceMeters).toBeCloseTo(330 * 0.3048, 1);
    expect(cf.distanceMeters).toBeCloseTo(402 * 0.3048, 1);
    expect(rf.distanceMeters).toBeCloseTo(325 * 0.3048, 1);
    expect(washita.group.children.length).toBeGreaterThan(6);
  });

  it('constructs Ironworks Fairgrounds Park with 312ft short RF porch, 18ft tin screen, and 6 floodlight towers', () => {
    const pbr = createPbrSurfaceSet(64);
    const ironworks = buildIronworksFairgrounds(pbr, QUALITY_PRESETS.ultra);
    const rf = ironworks.getWallAtSprayRad((42 * Math.PI) / 180);
    expect(rf.distanceMeters).toBeLessThan(98); // ~312 ft = 95.1m
    expect(rf.wallHeightMeters).toBeCloseTo(18 * 0.3048, 1);
    expect(rf.surfaceZone).toBe('corrugated_tin_wall');
    expect(ironworks.lightTowerCount).toBe(6);
  });

  it('smoothly transitions across all 4 broadcast camera angles', () => {
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 400);
    const director = new CameraDirector(cam);
    director.setMode('pitcher', true);
    expect(cam.position.z).toBeLessThan(-20); // Behind pitcher mound looking +Z

    director.setMode('batter', true);
    expect(cam.position.z).toBeGreaterThan(2.5); // Behind home plate looking -Z

    director.setMode('fielding_follow', false);
    director.update(0.1, [-12, 6, -55]);
    expect(director.currentMode).toBe('fielding_follow');
  });
});
```

- [ ] **Step 2: Run `stadiums.test.ts` to verify it fails**

Run: `npx vitest run tests/render/stadiums.test.ts --environment jsdom`
Expected: FAIL (`Cannot find module '../../src/render/stadiums/washita-municipal'`).

- [ ] **Step 3: Implement `stadium-types.ts`, `washita-municipal.ts`, `ironworks-fairgrounds.ts`, `camera-director.ts`, and `field-scene.ts`**

Write `src/render/stadiums/stadium-types.ts`:
```ts
import * as THREE from 'three';
import { SurfaceZone } from '../../sim/dirt-fielding';
import { StadiumId } from '../../sim/rules-engine';

export interface OutfieldWallSample {
  distanceMeters: number;
  wallHeightMeters: number;
  surfaceZone: SurfaceZone;
}

export interface BuiltStadium3D {
  id: StadiumId;
  displayName: string;
  clayRoughness: number;
  skyColorHex: number;
  fogColorHex: number;
  fogDensity: number;
  lightTowerCount: number;
  group: THREE.Group;
  getWallAtSprayRad(sprayRad: number): OutfieldWallSample;
}
```

Write `src/render/stadiums/washita-municipal.ts`:
```ts
import * as THREE from 'three';
import { BASE_POSITIONS, DIAMOND_METERS, FEET_TO_METERS } from '../../sim/coordinates';
import { QualityPresetConfig } from '../quality-manager';
import { PbrSurfaceSet } from '../textures/pbr-surfaces';
import { BuiltStadium3D, OutfieldWallSample } from './stadium-types';

export function buildCommonDiamondGeometry(
  group: THREE.Group,
  pbr: PbrSurfaceSet,
): void {
  const grassMat = new THREE.MeshStandardMaterial({
    map: pbr.bermudaGrass.map,
    normalMap: pbr.bermudaGrass.normalMap,
    roughnessMap: pbr.bermudaGrass.roughnessMap,
    roughness: pbr.bermudaGrass.roughness,
  });
  const clayMat = new THREE.MeshStandardMaterial({
    map: pbr.redClay.map,
    normalMap: pbr.redClay.normalMap,
    roughnessMap: pbr.redClay.roughnessMap,
    roughness: pbr.redClay.roughness,
  });

  // Outfield & foul-ground Bermuda turf plane
  const turf = new THREE.Mesh(new THREE.CircleGeometry(155, 64), grassMat);
  turf.rotation.x = -Math.PI / 2;
  turf.position.set(0, -0.01, -48);
  turf.receiveShadow = true;
  group.add(turf);

  // Skinned Oklahoma red-clay infield arc (29m radius around mound) + home-plate dirt circle
  const infieldSkin = new THREE.Mesh(new THREE.CircleGeometry(29.0, 48), clayMat);
  infieldSkin.rotation.x = -Math.PI / 2;
  infieldSkin.position.set(0, 0.004, DIAMOND_METERS.moundRubberZ);
  infieldSkin.receiveShadow = true;
  group.add(infieldSkin);

  const homeCircle = new THREE.Mesh(new THREE.CircleGeometry(4.1, 32), clayMat);
  homeCircle.rotation.x = -Math.PI / 2;
  homeCircle.position.set(0, 0.006, -0.4);
  homeCircle.receiveShadow = true;
  group.add(homeCircle);

  // Inner grass diamond cutout
  const innerGrass = new THREE.Mesh(
    new THREE.PlaneGeometry(24.2, 24.2),
    grassMat,
  );
  innerGrass.rotation.x = -Math.PI / 2;
  innerGrass.rotation.z = Math.PI / 4;
  innerGrass.position.set(0, 0.008, -19.397);
  innerGrass.receiveShadow = true;
  group.add(innerGrass);

  // Raised 10-inch pitcher's mound + white rubber slab
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.74, DIAMOND_METERS.moundHeightY, 28), clayMat);
  mound.position.set(0, DIAMOND_METERS.moundHeightY * 0.5, DIAMOND_METERS.moundRubberZ);
  mound.receiveShadow = true;
  group.add(mound);

  const chalkMat = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.9 });
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.03, 0.15), chalkMat);
  rubber.position.set(0, DIAMOND_METERS.moundHeightY + 0.01, DIAMOND_METERS.moundRubberZ);
  group.add(rubber);

  // Bases (1B, 2B, 3B) + Home Plate + Chalk Foul Lines
  for (const key of ['first', 'second', 'third'] as const) {
    const pos = BASE_POSITIONS[key];
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.38), chalkMat);
    bag.rotation.y = Math.PI / 4;
    bag.position.set(pos[0], 0.038, pos[2]);
    bag.castShadow = true;
    group.add(bag);
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 5), chalkMat);
  plate.position.set(0, 0.012, -0.15);
  group.add(plate);

  for (const sign of [1, -1] as const) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 108), chalkMat);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = sign * (-Math.PI / 4);
    line.position.set(sign * 38.1, 0.012, -38.1);
    group.add(line);
  }

  // Galvanized chain-link backstop behind home plate
  const backstopMat = new THREE.MeshStandardMaterial({
    color: '#7a8288',
    metalness: 0.65,
    roughness: 0.45,
    wireframe: true,
  });
  const backstop = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 7.5, 16, 4, true, -0.9, 1.8), backstopMat);
  backstop.position.set(0, 3.75, -2.5);
  group.add(backstop);
}

export function buildWashitaMunicipal(
  pbr: PbrSurfaceSet,
  quality: QualityPresetConfig,
): BuiltStadium3D {
  const group = new THREE.Group();
  group.name = 'WashitaCountyMunicipalField';
  buildCommonDiamondGeometry(group, pbr);

  // Afternoon 4:00 PM hard Oklahoma sun + warm red-clay ground bounce hemisphere
  const hemi = new THREE.HemisphereLight(0xdcebf7, 0x9b5336, 0.72);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d6, 2.15);
  sun.position.set(-48, 62, 34);
  if (quality.realtimeShadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -85;
    sun.shadow.camera.right = 85;
    sun.shadow.camera.top = 85;
    sun.shadow.camera.bottom = -85;
  }
  group.add(sun);

  const getWallAtSprayRad = (sprayRad: number): OutfieldWallSample => {
    // -45° LF = 330ft (100.58m), 0° CF = 402ft (122.53m), +45° RF = 325ft (99.06m)
    const clamped = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, sprayRad));
    const norm = clamped / (Math.PI / 4); // -1 (LF) .. 0 (CF) .. +1 (RF)
    const edgeFeet = norm < 0 ? 330 : 325;
    const centerBulge = (1 - norm * norm) * (402 - edgeFeet);
    return {
      distanceMeters: (edgeFeet + centerBulge) * FEET_TO_METERS,
      wallHeightMeters: 10 * FEET_TO_METERS, // 3.048 m weathered green timber wall
      surfaceZone: 'timber_wall',
    };
  };

  // Build segmented weathered green timber outfield fence + yellow home-run cap
  const timberMat = new THREE.MeshStandardMaterial({
    map: pbr.weatheredTimber.map,
    normalMap: pbr.weatheredTimber.normalMap,
    roughnessMap: pbr.weatheredTimber.roughnessMap,
    roughness: pbr.weatheredTimber.roughness,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: '#d8a63a', roughness: 0.7 });
  const segments = 28;
  for (let i = 0; i < segments; i++) {
    const a0 = -Math.PI / 4 + (i / segments) * (Math.PI / 2);
    const a1 = -Math.PI / 4 + ((i + 1) / segments) * (Math.PI / 2);
    const w0 = getWallAtSprayRad(a0);
    const w1 = getWallAtSprayRad(a1);
    const p0 = new THREE.Vector3(Math.sin(a0) * w0.distanceMeters, 0, -Math.cos(a0) * w0.distanceMeters);
    const p1 = new THREE.Vector3(Math.sin(a1) * w1.distanceMeters, 0, -Math.cos(a1) * w1.distanceMeters);
    const segLen = p0.distanceTo(p1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.15, w0.wallHeightMeters, 0.28), timberMat);
    panel.position.set(mid.x, w0.wallHeightMeters * 0.5, mid.z);
    panel.lookAt(0, w0.wallHeightMeters * 0.5, 0);
    panel.castShadow = quality.realtimeShadows;
    panel.receiveShadow = true;
    group.add(panel);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.18, 0.12, 0.34), capMat);
    cap.position.set(mid.x, w0.wallHeightMeters + 0.06, mid.z);
    cap.lookAt(0, w0.wallHeightMeters + 0.06, 0);
    group.add(cap);
  }

  // Covered concrete municipal grandstand + manual tin scoreboard in left-center
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#8d887f', roughness: 0.92 });
  const grandstand = new THREE.Mesh(new THREE.BoxGeometry(44, 8.5, 11), concreteMat);
  grandstand.position.set(0, 4.25, 18.5);
  group.add(grandstand);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.45, 14),
    new THREE.MeshStandardMaterial({ color: '#394b3e', metalness: 0.4, roughness: 0.6 }),
  );
  roof.position.set(0, 11.2, 17.5);
  group.add(roof);

  const scoreboard = new THREE.Mesh(
    new THREE.BoxGeometry(13.5, 5.2, 0.45),
    new THREE.MeshStandardMaterial({ color: '#203829', roughness: 0.8 }),
  );
  scoreboard.position.set(-34, 5.6, -112);
  scoreboard.lookAt(0, 4, 0);
  group.add(scoreboard);

  return {
    id: 'washita_municipal',
    displayName: 'Washita County Municipal Field',
    clayRoughness: 0.65,
    skyColorHex: 0x9ec3e6,
    fogColorHex: 0xcbdbe8,
    fogDensity: 0.0016,
    lightTowerCount: 0,
    group,
    getWallAtSprayRad,
  };
}
```

Write `src/render/stadiums/ironworks-fairgrounds.ts`:
```ts
import * as THREE from 'three';
import { FEET_TO_METERS } from '../../sim/coordinates';
import { QualityPresetConfig } from '../quality-manager';
import { PbrSurfaceSet } from '../textures/pbr-surfaces';
import { BuiltStadium3D, OutfieldWallSample } from './stadium-types';
import { buildCommonDiamondGeometry } from './washita-municipal';

export function buildIronworksFairgrounds(
  pbr: PbrSurfaceSet,
  quality: QualityPresetConfig,
): BuiltStadium3D {
  const group = new THREE.Group();
  group.name = 'IronworksFairgroundsPark';
  buildCommonDiamondGeometry(group, pbr);

  // 8:15 PM Twilight sky + 6 steel halogen light towers
  const hemi = new THREE.HemisphereLight(0x3a4d7a, 0x3b241b, 0.55);
  group.add(hemi);

  const keyFlood = new THREE.DirectionalLight(0xfff5e4, 2.05);
  keyFlood.position.set(36, 44, 26);
  if (quality.realtimeShadows) {
    keyFlood.castShadow = true;
    keyFlood.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    keyFlood.shadow.camera.near = 8;
    keyFlood.shadow.camera.far = 210;
    keyFlood.shadow.camera.left = -85;
    keyFlood.shadow.camera.right = 85;
    keyFlood.shadow.camera.top = 85;
    keyFlood.shadow.camera.bottom = -85;
  }
  group.add(keyFlood);

  const rimFlood = new THREE.DirectionalLight(0xdce8ff, 0.95);
  rimFlood.position.set(-52, 42, -98);
  group.add(rimFlood);

  const getWallAtSprayRad = (sprayRad: number): OutfieldWallSample => {
    // 340ft LF, 408ft CF, asymmetric 312ft short RF porch with 18ft corrugated-tin screen
    const clamped = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, sprayRad));
    const norm = clamped / (Math.PI / 4); // -1 (LF) .. +1 (RF)
    const edgeFeet = norm < 0 ? 340 : 312;
    const centerBulge = (1 - norm * norm) * (408 - edgeFeet);
    const isTinPorch = norm > 0.22;
    return {
      distanceMeters: (edgeFeet + centerBulge) * FEET_TO_METERS,
      wallHeightMeters: (isTinPorch ? 18 : 11) * FEET_TO_METERS,
      surfaceZone: isTinPorch ? 'corrugated_tin_wall' : 'timber_wall',
    };
  };

  const brickMat = new THREE.MeshStandardMaterial({ color: '#612c22', roughness: 0.88 });
  const tinMat = new THREE.MeshStandardMaterial({
    map: pbr.corrugatedTin.map,
    normalMap: pbr.corrugatedTin.normalMap,
    roughnessMap: pbr.corrugatedTin.roughnessMap,
    roughness: pbr.corrugatedTin.roughness,
    metalness: pbr.corrugatedTin.metalness,
  });

  const segments = 30;
  for (let i = 0; i < segments; i++) {
    const a0 = -Math.PI / 4 + (i / segments) * (Math.PI / 2);
    const a1 = -Math.PI / 4 + ((i + 1) / segments) * (Math.PI / 2);
    const w0 = getWallAtSprayRad(a0);
    const w1 = getWallAtSprayRad(a1);
    const p0 = new THREE.Vector3(Math.sin(a0) * w0.distanceMeters, 0, -Math.cos(a0) * w0.distanceMeters);
    const p1 = new THREE.Vector3(Math.sin(a1) * w1.distanceMeters, 0, -Math.cos(a1) * w1.distanceMeters);
    const segLen = p0.distanceTo(p1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);

    const mat = w0.surfaceZone === 'corrugated_tin_wall' ? tinMat : brickMat;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.16, w0.wallHeightMeters, 0.32), mat);
    panel.position.set(mid.x, w0.wallHeightMeters * 0.5, mid.z);
    panel.lookAt(0, w0.wallHeightMeters * 0.5, 0);
    panel.castShadow = quality.realtimeShadows;
    panel.receiveShadow = true;
    group.add(panel);
  }

  // 6 Steel Halogen Floodlight Towers
  const steelMat = new THREE.MeshStandardMaterial({ color: '#394048', metalness: 0.72, roughness: 0.42 });
  const bankMat = new THREE.MeshBasicMaterial({ color: '#fff9eb' });
  const towerCoords: readonly [number, number][] = [
    [-26, 14],
    [26, 14],
    [-68, -46],
    [66, -44],
    [-58, -108],
    [54, -99],
  ];
  for (const [tx, tz] of towerCoords) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 32, 8), steelMat);
    mast.position.set(tx, 16, tz);
    group.add(mast);

    const headBank = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 0.5), bankMat);
    headBank.position.set(tx, 32.4, tz);
    headBank.lookAt(0, 0, -28);
    group.add(headBank);
  }

  return {
    id: 'ironworks_fairgrounds',
    displayName: 'Ironworks Fairgrounds Park',
    clayRoughness: 0.5,
    skyColorHex: 0x1a243b,
    fogColorHex: 0x222c44,
    fogDensity: 0.0024,
    lightTowerCount: towerCoords.length,
    group,
    getWallAtSprayRad,
  };
}
```

Write `src/render/camera-director.ts`:
```ts
import * as THREE from 'three';
import { Vec3 } from '../sim/coordinates';

export type CameraMode = 'batter' | 'pitcher' | 'broadcast_high' | 'fielding_follow';

interface CameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

const STATIC_POSES: Record<Exclude<CameraMode, 'fielding_follow'>, CameraPose> = {
  batter: {
    pos: new THREE.Vector3(0.0, 1.58, 3.85),
    look: new THREE.Vector3(0.0, 1.05, -18.44),
    fov: 42,
  },
  pitcher: {
    pos: new THREE.Vector3(0.55, 2.55, -24.2),
    look: new THREE.Vector3(0.0, 0.85, 0.0),
    fov: 38,
  },
  broadcast_high: {
    pos: new THREE.Vector3(4.5, 12.8, 16.5),
    look: new THREE.Vector3(0.0, 0.8, -26.0),
    fov: 46,
  },
};

export class CameraDirector {
  private mode: CameraMode = 'batter';
  private readonly targetPos = new THREE.Vector3().copy(STATIC_POSES.batter.pos);
  private readonly targetLook = new THREE.Vector3().copy(STATIC_POSES.batter.look);
  private readonly currentLook = new THREE.Vector3().copy(STATIC_POSES.batter.look);
  private shakeTimer = 0;

  constructor(public readonly camera: THREE.PerspectiveCamera) {
    this.setMode('batter', true);
  }

  get currentMode(): CameraMode {
    return this.mode;
  }

  setMode(mode: CameraMode, snapImmediate = false): void {
    this.mode = mode;
    if (mode !== 'fielding_follow') {
      const p = STATIC_POSES[mode];
      this.targetPos.copy(p.pos);
      this.targetLook.copy(p.look);
      this.camera.fov = p.fov;
      this.camera.updateProjectionMatrix();
      if (snapImmediate) {
        this.camera.position.copy(p.pos);
        this.currentLook.copy(p.look);
        this.camera.lookAt(this.currentLook);
      }
    }
  }

  triggerContactImpulse(): void {
    this.shakeTimer = 0.14;
  }

  update(dt: number, liveBallPos?: Vec3): void {
    if (this.mode === 'fielding_follow' && liveBallPos) {
      this.targetLook.set(liveBallPos[0], Math.max(0.6, liveBallPos[1] * 0.6), liveBallPos[2]);
      this.targetPos.set(
        liveBallPos[0] * 0.45,
        Math.max(8.5, 9.5 + liveBallPos[1] * 0.45),
        Math.min(18.0, liveBallPos[2] * 0.35 + 16.0),
      );
    }

    const alpha = 1 - Math.exp(-7.5 * Math.min(0.1, dt));
    this.camera.position.lerp(this.targetPos, alpha);
    this.currentLook.lerp(this.targetLook, alpha);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.camera.position.y += Math.sin(this.shakeTimer * 90) * 0.035;
    }

    this.camera.lookAt(this.currentLook);
  }
}
```

Write `src/render/field-scene.ts`:
```ts
import * as THREE from 'three';
import { BASE_POSITIONS, DIAMOND_METERS, Vec3 } from '../sim/coordinates';
import { ClubDefinition } from '../sim/clubs-data';
import { DEFAULT_FIELDER_SPOTS } from '../sim/dirt-fielding';
import { FieldPosition, RosterPool } from '../sim/roster-pool';
import { MatchSimSnapshot, StadiumId } from '../sim/rules-engine';
import { AthleteRigInstance, applyUniformDirtWear, createAthleteRig } from './athlete-rig';
import { CameraDirector, CameraMode } from './camera-director';
import {
  QUALITY_PRESETS,
  QualityPresetConfig,
  QualityPresetName,
  attachWebGlContextRecovery,
  chooseInitialQualityPreset,
  detectRendererString,
} from './quality-manager';
import { buildIronworksFairgrounds } from './stadiums/ironworks-fairgrounds';
import { BuiltStadium3D } from './stadiums/stadium-types';
import { buildWashitaMunicipal } from './stadiums/washita-municipal';
import { PbrSurfaceSet, createPbrSurfaceSet } from './textures/pbr-surfaces';

export class FieldScene3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly cameraDirector: CameraDirector;

  private preset: QualityPresetConfig;
  private pbr: PbrSurfaceSet;
  private activeStadium!: BuiltStadium3D;
  private readonly ballMesh: THREE.Mesh;
  private readonly fielderRigs = new Map<FieldPosition, AthleteRigInstance>();
  private batterRig!: AthleteRigInstance;
  private readonly runnerRigs: Record<'first' | 'second' | 'third', AthleteRigInstance>;
  private readonly detachContextRecovery: () => void;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pool: RosterPool,
    private awayClub: ClubDefinition,
    private homeClub: ClubDefinition,
    initialStadiumId: StadiumId = 'washita_municipal',
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gpuStr = detectRendererString(this.renderer.getContext());
    this.preset = QUALITY_PRESETS[chooseInitialQualityPreset(gpuStr)];
    this.applyRendererSettings();

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 380);
    this.cameraDirector = new CameraDirector(this.camera);

    this.pbr = createPbrSurfaceSet(this.preset.textureSize);

    // Official cowhide baseball mesh + subtle visibility halo at distance
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(DIAMOND_METERS.ballRadius * 1.25, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#fbf9f3', roughness: 0.55 }),
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.position.set(0, 1.85, DIAMOND_METERS.pitchReleaseZ);
    this.scene.add(this.ballMesh);

    this.runnerRigs = {
      first: this.spawnRig(awayClub, 0, 'runner'),
      second: this.spawnRig(awayClub, 1, 'runner'),
      third: this.spawnRig(awayClub, 2, 'runner'),
    };
    this.loadStadium(initialStadiumId);
    this.rebuildActiveAthletes(true);

    this.detachContextRecovery = attachWebGlContextRecovery(
      canvas,
      () => {},
      () => {
        this.pbr = createPbrSurfaceSet(this.preset.textureSize);
        this.loadStadium(this.activeStadium.id);
      },
    );
    window.addEventListener('resize', this.handleResize);
  }

  get currentPreset(): QualityPresetName {
    return this.preset.name;
  }

  get stadium(): BuiltStadium3D {
    return this.activeStadium;
  }

  setQualityPreset(name: QualityPresetName): void {
    this.preset = QUALITY_PRESETS[name];
    this.applyRendererSettings();
    this.pbr = createPbrSurfaceSet(this.preset.textureSize);
    this.loadStadium(this.activeStadium.id);
  }

  loadStadium(id: StadiumId): void {
    if (this.activeStadium) {
      this.scene.remove(this.activeStadium.group);
    }
    this.activeStadium =
      id === 'ironworks_fairgrounds'
        ? buildIronworksFairgrounds(this.pbr, this.preset)
        : buildWashitaMunicipal(this.pbr, this.preset);
    this.scene.background = new THREE.Color(this.activeStadium.skyColorHex);
    this.scene.fog = new THREE.FogExp2(this.activeStadium.fogColorHex, this.activeStadium.fogDensity);
    this.scene.add(this.activeStadium.group);
  }

  setClubs(awayClub: ClubDefinition, homeClub: ClubDefinition, isTopInning: boolean): void {
    this.awayClub = awayClub;
    this.homeClub = homeClub;
    this.rebuildActiveAthletes(isTopInning);
  }

  rebuildActiveAthletes(isTopInning: boolean): void {
    for (const rig of this.fielderRigs.values()) this.scene.remove(rig.root);
    this.fielderRigs.clear();
    if (this.batterRig) this.scene.remove(this.batterRig.root);

    const defClub = isTopInning ? this.homeClub : this.awayClub;
    const batClub = isTopInning ? this.awayClub : this.homeClub;

    (Object.keys(DEFAULT_FIELDER_SPOTS) as FieldPosition[]).forEach((pos) => {
      const pIdx = defClub.fieldAlignment[pos];
      const role = pos === 'P' ? 'pitcher' : pos === 'C' ? 'catcher' : 'fielder';
      const rig = this.spawnRig(defClub, pIdx, role);
      const spot = DEFAULT_FIELDER_SPOTS[pos];
      rig.root.position.set(spot[0], spot[1], spot[2]);
      if (pos === 'C') {
        rig.root.lookAt(0, 0, -18.44);
      } else {
        rig.root.lookAt(0, 0, 0);
      }
      this.fielderRigs.set(pos, rig);
      this.scene.add(rig.root);
    });

    const batterIdx = batClub.battingOrderIndices[0]!;
    const batterMeta = this.pool.getMeta(batterIdx);
    this.batterRig = this.spawnRig(batClub, batterIdx, 'batter');
    const boxX = batterMeta.bats === 'L' ? 0.68 : -0.68;
    this.batterRig.root.position.set(boxX, 0, -0.18);
    this.batterRig.root.rotation.y = batterMeta.bats === 'L' ? -Math.PI / 2 : Math.PI / 2;
    this.batterRig.setAnimation('bat_stance', 0.05);
    this.scene.add(this.batterRig.root);

    for (const key of ['first', 'second', 'third'] as const) {
      const rRig = this.runnerRigs[key];
      const bp = BASE_POSITIONS[key];
      rRig.root.position.set(bp[0], 0, bp[2]);
      rRig.root.lookAt(0, 0, key === 'first' ? -38.8 : 0);
      this.scene.add(rRig.root);
    }
  }

  triggerPitchAnimation(): void {
    this.fielderRigs.get('P')?.setAnimation('pitch_delivery', 0.08);
  }

  triggerSwingAnimation(): void {
    this.batterRig?.setAnimation('bat_swing', 0.05);
  }

  resetPlayPoses(): void {
    this.fielderRigs.forEach((rig, pos) => {
      rig.setAnimation(pos === 'P' ? 'pitch_windup' : 'idle_ready', 0.15);
    });
    this.batterRig?.setAnimation('bat_stance', 0.15);
  }

  syncSnapshot(snap: MatchSimSnapshot, ballPos: Vec3, dt: number): void {
    this.ballMesh.position.set(ballPos[0], Math.max(DIAMOND_METERS.ballRadius, ballPos[1]), ballPos[2]);

    this.runnerRigs.first.root.visible = snap.bases.first !== null;
    this.runnerRigs.second.root.visible = snap.bases.second !== null;
    this.runnerRigs.third.root.visible = snap.bases.third !== null;

    this.fielderRigs.forEach((rig, pos) => {
      const defClub = snap.isTopInning ? this.homeClub : this.awayClub;
      const idx = defClub.fieldAlignment[pos];
      const targetDirt = this.pool.dirtWear[idx] ?? 0;
      if (targetDirt > rig.uniformState.redClayStain) {
        applyUniformDirtWear(rig, targetDirt - rig.uniformState.redClayStain);
      }
      rig.update(dt);
    });
    this.batterRig?.update(dt);
    this.cameraDirector.update(dt, ballPos);
    this.renderer.render(this.scene, this.camera);
  }

  setCameraMode(mode: CameraMode, snapImmediate = false): void {
    this.cameraDirector.setMode(mode, snapImmediate);
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.detachContextRecovery();
    this.renderer.dispose();
  }

  private spawnRig(
    club: ClubDefinition,
    rosterIdx: number,
    role: 'pitcher' | 'batter' | 'catcher' | 'fielder' | 'runner',
  ): AthleteRigInstance {
    const meta = this.pool.getMeta(rosterIdx);
    return createAthleteRig({
      heightMeters: meta.heightMeters,
      jerseyHex: club.jerseyBaseHex,
      trimHex: club.primaryHex,
      skinHex: meta.skinToneHex,
      jerseyNumber: meta.jerseyNumber,
      role,
      throws: meta.throws,
    });
  }

  private applyRendererSettings(): void {
    const pr = Math.min(window.devicePixelRatio || 1, this.preset.pixelRatioCap);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = this.preset.realtimeShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
  }

  private readonly handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  };
}
```

- [ ] **Step 4: Run `stadiums.test.ts` and verify PASS**

Run: `npx vitest run tests/render/stadiums.test.ts --environment jsdom`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Commit Task 8**

```powershell
git add src/render/stadiums/stadium-types.ts src/render/stadiums/washita-municipal.ts src/render/stadiums/ironworks-fairgrounds.ts src/render/camera-director.ts src/render/field-scene.ts tests/render/stadiums.test.ts
git commit -m "feat(render): implement Washita and Ironworks 3D ballparks, broadcast cameras, and FieldScene3D"
```

---

### Task 9: 2K Photorealistic Scouting Portrait Pipeline, Regional-Cable Broadcast HUD & 1P/2P/Gamepad Controls

**Owner:** Claude Sonnet 5.5 (with Gemini 4 Carbon `image-generator` 2K Portrait Batch)  
**Files:**
- Create: `src/ui/styles.css`
- Create: `src/ui/portraits.ts`
- Create: `scripts/generate-portraits-manifest.mjs`
- Create: `src/ui/input-controller.ts`
- Create: `src/ui/broadcast-hud.ts`
- Test: `tests/ui/input-hud.test.ts`

- [ ] **Step 1: Write the failing Input & Broadcast HUD test (`tests/ui/input-hud.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import { MatchRulesEngine } from '../../src/sim/rules-engine';
import { BroadcastHud } from '../../src/ui/broadcast-hud';
import { InputController } from '../../src/ui/input-controller';
import { buildFallbackPortraitDataUri, buildGeminiPortraitPrompt } from '../../src/ui/portraits';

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
    const target = new EventTarget() as Window;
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

    target.dispatchEvent(new Event('gamepaddisconnected'));
    expect(disconnected).toBe(true);
    input.dispose();
  });

  it('renders scorebug, scouting portrait card, and count LEDs without DOM errors', () => {
    const root = document.createElement('div');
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
```

- [ ] **Step 2: Run `input-hud.test.ts` to verify it fails**

Run: `npx vitest run tests/ui/input-hud.test.ts --environment jsdom`
Expected: FAIL (`Cannot find module '../../src/ui/broadcast-hud'`).

- [ ] **Step 3: Implement `src/ui/styles.css`, `src/ui/portraits.ts`, `scripts/generate-portraits-manifest.mjs`, `src/ui/input-controller.ts`, and `src/ui/broadcast-hud.ts`**

Write `src/ui/styles.css`:
```css
:root {
  --bg-ink: rgba(16, 15, 14, 0.88);
  --bg-card: rgba(24, 22, 20, 0.92);
  --clay-accent: #b84a27;
  --gold-accent: #d9a441;
  --chalk-text: #f3efe6;
  --muted-text: #b7afa2;
  --border-subtle: rgba(243, 239, 230, 0.16);
  font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
}

* {
  box-sizing: border-box;
  user-select: none;
}

html,
body,
#app-shell {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #12100e;
  color: var(--chalk-text);
}

#scene-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

#hud-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px 18px;
}

.rd-topbar {
  pointer-events: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  background: var(--bg-ink);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 8px 12px;
  backdrop-filter: blur(6px);
}

.rd-brand {
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-size: 14px;
  color: var(--gold-accent);
}

.rd-controls-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.rd-select,
.rd-btn {
  background: #231f1c;
  color: var(--chalk-text);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.rd-btn:hover,
.rd-select:hover {
  border-color: var(--gold-accent);
}

.rd-btn-primary {
  background: var(--clay-accent);
  border-color: #d76540;
}

.rd-strikezone-wrap {
  position: absolute;
  left: 50%;
  top: 54%;
  transform: translate(-50%, -50%);
  width: 148px;
  height: 184px;
  border: 1.5px solid rgba(243, 239, 230, 0.36);
  border-radius: 2px;
  pointer-events: none;
}

.rd-reticle {
  position: absolute;
  width: 22px;
  height: 22px;
  border: 2px solid var(--gold-accent);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 8px rgba(0, 0, 0, 0.65);
}

.rd-bottom-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.rd-scouting-card {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-left: 4px solid var(--clay-accent);
  border-radius: 6px;
  padding: 10px 14px;
  min-width: 310px;
}

.rd-portrait-img {
  width: 68px;
  height: 68px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--border-subtle);
  transition: opacity 220ms ease-in-out;
}

.rd-player-meta h3 {
  margin: 0 0 3px;
  font-size: 15px;
  font-weight: 700;
}

.rd-player-meta p {
  margin: 0;
  font-size: 12px;
  color: var(--muted-text);
}

.rd-booth-ticker {
  align-self: center;
  max-width: 480px;
  background: rgba(14, 13, 12, 0.84);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 7px 13px;
  font-size: 13px;
  font-style: italic;
  color: #e6dfd3;
  text-align: center;
}

.rd-scorebug {
  pointer-events: auto;
  display: grid;
  grid-template-columns: auto auto auto;
  gap: 12px;
  align-items: center;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-bottom: 3px solid var(--gold-accent);
  border-radius: 6px;
  padding: 10px 15px;
  font-variant-numeric: tabular-nums;
}

.rd-club-lines {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rd-club-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-weight: 700;
  font-size: 14px;
}

.rd-state-box {
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted-text);
  border-left: 1px solid var(--border-subtle);
  padding-left: 12px;
}

.rd-gun-box {
  border-left: 1px solid var(--border-subtle);
  padding-left: 12px;
  text-align: right;
}

.rd-mph {
  font-size: 16px;
  font-weight: 800;
  color: var(--gold-accent);
}

.rd-modal-backdrop {
  pointer-events: auto;
  position: absolute;
  inset: 0;
  background: rgba(8, 7, 7, 0.76);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.rd-dugout-modal {
  max-width: 540px;
  width: 100%;
  background: #1b1816;
  border: 1px solid var(--gold-accent);
  border-radius: 8px;
  padding: 20px 22px;
}

.rd-dugout-modal h2 {
  margin: 0 0 8px;
  font-size: 18px;
  color: var(--gold-accent);
}

.rd-dugout-choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}

.rd-choice-btn {
  text-align: left;
  background: #27221f;
  color: var(--chalk-text);
  border: 1px solid var(--border-subtle);
  border-radius: 5px;
  padding: 10px 12px;
  font-size: 13px;
  cursor: pointer;
}

.rd-choice-btn:hover {
  border-color: var(--gold-accent);
  background: #312a26;
}
```

Write `src/ui/portraits.ts`:
```ts
import { ClubDefinition } from '../sim/clubs-data';
import { AthleteRegistration } from '../sim/roster-pool';

const resolvedCache = new Map<string, string>();

export function buildGeminiPortraitPrompt(
  athlete: AthleteRegistration,
  club: ClubDefinition,
): string {
  return [
    `35mm sports photography close-up scouting portrait of ${athlete.fullName},`,
    `an independent minor-league baseball ${athlete.primaryPos} for the ${club.city} ${club.nickname}.`,
    `Natural anatomical human head proportions, weathered baseball cap (${club.primaryHex}) and buttoned jersey (${club.jerseyBaseHex}),`,
    `subtle stadium dust, afternoon sun squint, shallow depth of field in front of a chain-link dugout backstop,`,
    `authentic photojournalism, zero cartoon exaggeration, 2K resolution.`,
  ].join(' ');
}

export function buildFallbackPortraitDataUri(
  athlete: AthleteRegistration,
  club: ClubDefinition,
): string {
  const initials = athlete.fullName
    .split(' ')
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2a2522"/>
        <stop offset="100%" stop-color="#141210"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" fill="url(#bg)"/>
    <path d="M22 128 C26 94, 102 94, 106 128 Z" fill="${club.jerseyBaseHex}" stroke="${club.primaryHex}" stroke-width="4"/>
    <rect x="54" y="72" width="20" height="22" rx="6" fill="${athlete.skinToneHex}"/>
    <ellipse cx="64" cy="54" rx="20" ry="24" fill="${athlete.skinToneHex}"/>
    <path d="M43 47 C45 27, 83 27, 85 47 Z" fill="${club.primaryHex}"/>
    <path d="M40 47 Q64 41 90 49 L86 52 Q64 46 42 50 Z" fill="${club.secondaryHex}"/>
    <text x="10" y="22" fill="#d9a441" font-family="sans-serif" font-weight="700" font-size="14">#${athlete.jerseyNumber}</text>
    <text x="96" y="22" fill="#b7afa2" font-family="sans-serif" font-weight="600" font-size="12">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function resolvePortraitSrc(
  athlete: AthleteRegistration,
  club: ClubDefinition,
  onUpgrade?: (loadedUrl: string) => void,
): string {
  const cached = resolvedCache.get(athlete.portraitKey);
  if (cached) return cached;

  const fallback = buildFallbackPortraitDataUri(athlete, club);
  resolvedCache.set(athlete.portraitKey, fallback);

  if (typeof Image !== 'undefined') {
    const img = new Image();
    const candidate = `./assets/portraits/${athlete.portraitKey}.png`;
    img.onload = () => {
      resolvedCache.set(athlete.portraitKey, candidate);
      onUpgrade?.(candidate);
    };
    img.onerror = () => {};
    img.src = candidate;
  }
  return fallback;
}
```

Write `scripts/generate-portraits-manifest.mjs`:
```js
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const PORTRAITS_DIR = path.resolve('public/assets/portraits');

async function main() {
  await mkdir(PORTRAITS_DIR, { recursive: true });
  const files = (await readdir(PORTRAITS_DIR)).filter((f) => /\.(png|jpg|webp)$/i.test(f));
  await writeFile(
    path.join(PORTRAITS_DIR, 'manifest.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), count: files.length, files }, null, 2),
  );
  console.log(`Portrait manifest updated (${files.length} high-res portraits indexed).`);
}

main();
```

Write `src/ui/input-controller.ts`:
```ts
import { STRIKE_ZONE } from '../sim/coordinates';
import { PitchType } from '../sim/roster-pool';

const PITCH_HOTKEYS: Record<string, PitchType> = {
  Digit1: 'four_seam',
  Digit2: 'two_seam',
  Digit3: 'curveball',
  Digit4: 'slider',
  Digit5: 'changeup',
};

export class InputController {
  private readonly keysDown = new Set<string>();
  private p1Aim: [number, number] = [0, 0.78];
  private p2Aim: [number, number] = [0, 0.78];
  private selectedPitch: PitchType = 'four_seam';
  private onPitchOrSwingTrigger: ((player: 1 | 2, powerMode: boolean) => void) | null = null;

  constructor(
    private readonly win: Window = window,
    private readonly onGamepadDisconnected?: () => void,
  ) {
    this.win.addEventListener('keydown', this.onWindowKeyDown as EventListener);
    this.win.addEventListener('keyup', this.onWindowKeyUp as EventListener);
    this.win.addEventListener('gamepaddisconnected', this.onPadLost as EventListener);
  }

  bindActionHandler(fn: (player: 1 | 2, powerMode: boolean) => void): void {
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
    const speedX = 0.55 * dt;
    const speedY = 0.65 * dt;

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

    // Poll XInput gamepads if available
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      const pad0 = pads[0];
      if (pad0) {
        if (Math.abs(pad0.axes[0] ?? 0) > 0.15) this.p1Aim[0] += (pad0.axes[0] ?? 0) * speedX;
        if (Math.abs(pad0.axes[1] ?? 0) > 0.15) this.p1Aim[1] -= (pad0.axes[1] ?? 0) * speedY;
        if (pad0.buttons[0]?.pressed) this.onPitchOrSwingTrigger?.(1, false);
        if (pad0.buttons[2]?.pressed) this.onPitchOrSwingTrigger?.(1, true);
      }
      const pad1 = pads[1];
      if (pad1) {
        if (Math.abs(pad1.axes[0] ?? 0) > 0.15) this.p2Aim[0] += (pad1.axes[0] ?? 0) * speedX;
        if (Math.abs(pad1.axes[1] ?? 0) > 0.15) this.p2Aim[1] -= (pad1.axes[1] ?? 0) * speedY;
        if (pad1.buttons[0]?.pressed) this.onPitchOrSwingTrigger?.(2, false);
      }
    }

    this.clampAim(this.p1Aim);
    this.clampAim(this.p2Aim);
  }

  dispose(): void {
    this.win.removeEventListener('keydown', this.onWindowKeyDown as EventListener);
    this.win.removeEventListener('keyup', this.onWindowKeyUp as EventListener);
    this.win.removeEventListener('gamepaddisconnected', this.onPadLost as EventListener);
  }

  private clampAim(aim: [number, number]): void {
    const maxX = STRIKE_ZONE.halfWidthX + 0.14;
    aim[0] = Math.max(-maxX, Math.min(maxX, aim[0]));
    aim[1] = Math.max(STRIKE_ZONE.bottomY - 0.14, Math.min(STRIKE_ZONE.topY + 0.14, aim[1]));
  }

  private readonly onWindowKeyDown = (e: KeyboardEvent): void => {
    this.handleKeyDown(e.code);
  };

  private readonly onWindowKeyUp = (e: KeyboardEvent): void => {
    this.handleKeyUp(e.code);
  };

  private readonly onPadLost = (): void => {
    this.onGamepadDisconnected?.();
  };
}
```

Write `src/ui/broadcast-hud.ts`:
```ts
import { DugoutDilemma } from '../events/dugout-events';
import { CameraMode } from '../render/camera-director';
import { QualityPresetName } from '../render/quality-manager';
import { STRIKE_ZONE } from '../sim/coordinates';
import { ClubDefinition } from '../sim/clubs-data';
import { PitchType, RosterPool } from '../sim/roster-pool';
import { GameMode, MatchSimSnapshot, StadiumId } from '../sim/rules-engine';
import { resolvePortraitSrc } from './portraits';

export interface HudCallbacks {
  onSelectMode(mode: GameMode): void;
  onSelectStadium(id: StadiumId): void;
  onSelectCamera(mode: CameraMode): void;
  onSelectQuality(preset: QualityPresetName): void;
  onPitchAction(): void;
  onSwingAction(power: boolean): void;
  onDugoutChoice(choiceIndex: number): void;
}

export interface HudFrameExtras {
  aimXY: readonly [number, number];
  selectedPitch: PitchType;
  lastPitchMph: number;
  boothCaption: string;
  quality: QualityPresetName;
  cameraMode: CameraMode;
  activeDilemma?: DugoutDilemma | null;
  controllerWarning?: string | null;
}

export class BroadcastHud {
  constructor(
    private readonly root: HTMLElement,
    private readonly pool: RosterPool,
    private awayClub: ClubDefinition,
    private homeClub: ClubDefinition,
    private readonly cb: HudCallbacks,
  ) {}

  render(snap: MatchSimSnapshot, extras: HudFrameExtras): void {
    const batterMeta = this.pool.getMeta(snap.currentBatterIndex);
    const pitcherMeta = this.pool.getMeta(snap.currentPitcherIndex);
    const batClub = snap.isTopInning ? this.awayClub : this.homeClub;
    const portraitSrc = resolvePortraitSrc(batterMeta, batClub, (upgradedUrl) => {
      const el = this.root.querySelector<HTMLImageElement>('#rd-active-portrait');
      if (el) el.src = upgradedUrl;
    });

    const ab = this.pool.atBats[snap.currentBatterIndex] ?? 0;
    const hits = this.pool.hits[snap.currentBatterIndex] ?? 0;
    const avg = ab > 0 ? (hits / ab).toFixed(3).replace(/^0/, '') : '.285';
    const staminaPct = Math.round((this.pool.stamina[snap.currentPitcherIndex] ?? 1) * 100);

    // Map metric strike-zone aim into percentage inside strikezone box
    const normX = ((extras.aimXY[0] / (STRIKE_ZONE.halfWidthX + 0.14)) * 0.5 + 0.5) * 100;
    const normY =
      (1 - (extras.aimXY[1] - (STRIKE_ZONE.bottomY - 0.14)) / (STRIKE_ZONE.topY - STRIKE_ZONE.bottomY + 0.28)) *
      100;

    const basesLabel = [
      snap.bases.first !== null ? '1B' : '·',
      snap.bases.second !== null ? '2B' : '·',
      snap.bases.third !== null ? '3B' : '·',
    ].join(' ');

    this.root.innerHTML = `
      <header class="rd-topbar">
        <div class="rd-brand">RED DIRT // INDEPENDENT BASEBALL</div>
        <div class="rd-controls-strip">
          <select class="rd-select" id="rd-mode-sel" aria-label="Game Mode">
            ${this.opt('exhibition_1p', '9-Inn Exhibition (1P)', snap.mode)}
            ${this.opt('exhibition_2p', '9-Inn Local 2P', snap.mode)}
            ${this.opt('batting_practice', 'Batting Practice', snap.mode)}
            ${this.opt('fielding_drill', 'Fielding Drill', snap.mode)}
            ${this.opt('home_run_derby', 'Home Run Derby', snap.mode)}
          </select>
          <select class="rd-select" id="rd-stadium-sel" aria-label="Ballpark">
            ${this.opt('washita_municipal', 'Washita Municipal (Day)', snap.stadiumId)}
            ${this.opt('ironworks_fairgrounds', 'Ironworks Park (Twilight)', snap.stadiumId)}
          </select>
          <select class="rd-select" id="rd-cam-sel" aria-label="Broadcast Camera">
            ${this.opt('batter', 'Batter View', extras.cameraMode)}
            ${this.opt('pitcher', 'Pitcher Broadcast', extras.cameraMode)}
            ${this.opt('broadcast_high', 'Press Box High', extras.cameraMode)}
            ${this.opt('fielding_follow', 'Fielding Pursuit', extras.cameraMode)}
          </select>
          <select class="rd-select" id="rd-qual-sel" aria-label="Graphics Preset">
            ${this.opt('integrated', 'GPU: Integrated (60 FPS)', extras.quality)}
            ${this.opt('balanced', 'GPU: Balanced', extras.quality)}
            ${this.opt('ultra', 'GPU: Ultra Showcase', extras.quality)}
          </select>
          <button class="rd-btn rd-btn-primary" id="rd-pitch-btn">Deliver Pitch [Space]</button>
          <button class="rd-btn" id="rd-swing-btn">Contact Swing</button>
          <button class="rd-btn" id="rd-power-btn">Power Swing [F]</button>
        </div>
      </header>

      <div class="rd-strikezone-wrap">
        <div class="rd-reticle" style="left:${normX.toFixed(1)}%; top:${normY.toFixed(1)}%;"></div>
      </div>

      <div class="rd-booth-ticker" role="status">
        ${extras.controllerWarning ? `<strong>[Controller]</strong> ${extras.controllerWarning} — ` : ''}
        ${extras.boothCaption}
      </div>

      <footer class="rd-bottom-row">
        <section class="rd-scouting-card">
          <img id="rd-active-portrait" class="rd-portrait-img" src="${portraitSrc}" alt="${batterMeta.fullName} scouting portrait" />
          <div class="rd-player-meta">
            <h3>#${batterMeta.jerseyNumber} ${batterMeta.fullName} (${batterMeta.primaryPos})</h3>
            <p>Bats: ${batterMeta.bats} · AVG ${avg} · CON ${Math.round(this.pool.contact[snap.currentBatterIndex] ?? 60)} · POW ${Math.round(this.pool.power[snap.currentBatterIndex] ?? 60)}</p>
            <p>Pitching: ${pitcherMeta.fullName} (${staminaPct}% Stamina · [${extras.selectedPitch.replace('_', ' ').toUpperCase()}])</p>
          </div>
        </section>

        <section class="rd-scorebug" aria-label="Broadcast Scorebug">
          <div class="rd-club-lines">
            <div class="rd-club-row"><span>${this.awayClub.abbreviation}</span><span>${snap.awayScore} (H:${snap.awayHits} E:${snap.awayErrors})</span></div>
            <div class="rd-club-row"><span>${this.homeClub.abbreviation}</span><span>${snap.homeScore} (H:${snap.homeHits} E:${snap.homeErrors})</span></div>
          </div>
          <div class="rd-state-box">
            <div><strong>${snap.isTopInning ? 'TOP' : 'BOT'} ${snap.inning}</strong> · ${snap.outs} OUT</div>
            <div>COUNT <strong>${snap.balls}-${snap.strikes}</strong></div>
            <div>BASES: ${basesLabel}</div>
          </div>
          <div class="rd-gun-box">
            <div class="rd-mph">${extras.lastPitchMph.toFixed(1)} MPH</div>
            <div style="font-size:11px;color:#b7afa2;">${
              snap.mode === 'home_run_derby'
                ? `DERBY HR: ${snap.derbyHomeRuns} (${snap.derbyOutsRemaining} OUTS LEFT)`
                : 'RADAR GUN'
            }</div>
          </div>
        </section>
      </footer>

      ${extras.activeDilemma ? this.renderDilemmaModal(extras.activeDilemma) : ''}
    `;

    this.bindEvents();
  }

  private renderDilemmaModal(d: DugoutDilemma): string {
    return `
      <div class="rd-modal-backdrop" id="rd-dugout-modal">
        <div class="rd-dugout-modal" role="dialog" aria-modal="true">
          <h2>CLUBHOUSE // ${d.title}</h2>
          <p style="font-size:13px;line-height:1.5;color:#dcd5c8;">${d.situation}</p>
          <div class="rd-dugout-choices">
            ${d.choices
              .map(
                (c, idx) =>
                  `<button class="rd-choice-btn" data-choice-idx="${idx}"><strong>${idx + 1}.</strong> ${c.label}</button>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  private opt(val: string, label: string, active: string): string {
    return `<option value="${val}" ${val === active ? 'selected' : ''}>${label}</option>`;
  }

  private bindEvents(): void {
    this.root.querySelector<HTMLSelectElement>('#rd-mode-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectMode((e.target as HTMLSelectElement).value as GameMode);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-stadium-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectStadium((e.target as HTMLSelectElement).value as StadiumId);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-cam-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectCamera((e.target as HTMLSelectElement).value as CameraMode);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-qual-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectQuality((e.target as HTMLSelectElement).value as QualityPresetName);
    });
    this.root.querySelector('#rd-pitch-btn')?.addEventListener('click', () => this.cb.onPitchAction());
    this.root.querySelector('#rd-swing-btn')?.addEventListener('click', () => this.cb.onSwingAction(false));
    this.root.querySelector('#rd-power-btn')?.addEventListener('click', () => this.cb.onSwingAction(true));
    this.root.querySelectorAll<HTMLButtonElement>('.rd-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.choiceIdx ?? 0);
        this.cb.onDugoutChoice(idx);
      });
    });
  }
}
```

- [ ] **Step 4: Run `input-hud.test.ts` and verify PASS**

Run: `npx vitest run tests/ui/input-hud.test.ts --environment jsdom`
Expected: `1 passed (3)` with exit code `0`.

- [ ] **Step 5: Generate initial 2K realistic scouting portraits via `image-generator` subagent (Gemini 4 Carbon) into `public/assets/portraits/<portraitKey>.png` and run `node scripts/generate-portraits-manifest.mjs`**

Run: `node scripts/generate-portraits-manifest.mjs`
Expected: `Portrait manifest updated (...)` with exit code `0`.

- [ ] **Step 6: Commit Task 9**

```powershell
git add src/ui/styles.css src/ui/portraits.ts scripts/generate-portraits-manifest.mjs src/ui/input-controller.ts src/ui/broadcast-hud.ts tests/ui/input-hud.test.ts
git commit -m "feat(ui): add regional-cable broadcast HUD, 2K portrait loader, and 1P/2P/gamepad controls"
```

---

### Task 10: Decoupled "Hank Mercer" Booth Broadcaster, Field Web Audio & 3-Choice Gritty Dugout Event Engine

**Owner:** Claude Sonnet 5.5  
**Files:**
- Create: `src/events/field-audio.ts`
- Create: `src/events/hank-mercer-booth.ts`
- Create: `src/events/dugout-events.ts`
- Test: `tests/events/dugout-events.test.ts`

- [ ] **Step 1: Write the failing Hank Mercer & 3-Choice Dugout Events test (`tests/events/dugout-events.test.ts`)**

```ts
import { describe, expect, it } from 'vitest';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import { createSeededRng } from '../../src/sim/rng';
import { DUGOUT_DILEMMAS, resolveDugoutChoice } from '../../src/events/dugout-events';
import { formatHankMercerCall } from '../../src/events/hank-mercer-booth';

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
```

- [ ] **Step 2: Run `dugout-events.test.ts` to verify it fails**

Run: `npx vitest run tests/events/dugout-events.test.ts`
Expected: FAIL (`Cannot find module '../../src/events/dugout-events'`).

- [ ] **Step 3: Implement `src/events/field-audio.ts`, `src/events/hank-mercer-booth.ts`, and `src/events/dugout-events.ts`**

Write `src/events/field-audio.ts`:
```ts
export class FieldAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playWoodBatCrack(exitVelocityMph: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 720 + Math.min(480, (exitVelocityMph - 70) * 9);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playMittPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playTinWallBang(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(168, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.28);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  speakBoothLine(line: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line.replace(/^Hank Mercer:\s*/i, ''));
      utter.pitch = 0.78;
      utter.rate = 0.96;
      utter.volume = 0.65;
      window.speechSynthesis.speak(utter);
    } catch {
      // Caption ticker remains primary fallback
    }
  }
}
```

Write `src/events/hank-mercer-booth.ts`:
```ts
import { RosterPool } from '../sim/roster-pool';
import { PlayOutcomeEvent } from '../sim/rules-engine';

export function formatHankMercerCall(ev: PlayOutcomeEvent, pool: RosterPool): string {
  const batter = pool.getMeta(ev.batterIndex).fullName;
  const pitcher = pool.getMeta(ev.pitcherIndex).fullName;
  const pos = ev.fielderPos ?? 'infield';

  switch (ev.code) {
    case 'booted_error':
      return `Hank Mercer: That Washita clay hasn't seen a drag screen since Tuesday—skips right off ${pos}'s wrist. Score it an error, and ${pitcher} just stares at the dirt.`;
    case 'wild_throw_error':
      return `Hank Mercer: Rushed the transfer at ${pos} and air-mailed it into the beer signage down the first-base line.`;
    case 'bad_hop_single':
      return `Hank Mercer: Hit a pebble on the lip of the red clay and jumped sideways over ${pos}'s leather. In this league, ugly counts the same in the box score.`;
    case 'tin_wall_double':
      return `Hank Mercer: ${batter} smokes a liner off the corrugated tin in right! Woke up half the fairgrounds—stand-up double.`;
    case 'home_run':
      return `Hank Mercer: ${batter} gets the barrel head out—${ev.distanceFeet ?? 395} feet over the timber and out toward the gravel lot.`;
    case 'strikeout_looking':
      return `Hank Mercer: ${pitcher} paints the outer black. ${batter} never moved the ash off his shoulder.`;
    case 'strikeout_swinging':
      return `Hank Mercer: Pulled the string and ${batter} swung through nothing but warm evening air.`;
    case 'infield_fly_out':
      return `Hank Mercer: Mile-high pop on the skin—umpire points skyward for the infield fly before anybody tries getting cute.`;
    case 'double_play':
      return `Hank Mercer: Turned clean across the bag—two down and ${pitcher} buys himself another inning on a tired arm.`;
    case 'walk':
      return `Hank Mercer: Misses low for ball four. ${pitcher}'s losing his release point and the bullpen's finally stirring.`;
    default:
      return `Hank Mercer: ${batter} vs. ${pitcher} — ${ev.description}`;
  }
}
```

Write `src/events/dugout-events.ts`:
```ts
import { RosterPool } from '../sim/roster-pool';
import { SeededRng } from '../sim/rng';

export interface DugoutChoice {
  label: string;
  riskTag: 'grit' | 'substance' | 'scandal' | 'discipline';
  resolve(athleteIdx: number, pool: RosterPool, rng: SeededRng): DugoutResolution;
}

export interface DugoutDilemma {
  id: string;
  title: string;
  situation: string;
  choices: readonly [DugoutChoice, DugoutChoice, DugoutChoice, ...DugoutChoice[]];
}

export interface DugoutResolution {
  narrativeResult: string;
  staminaDelta: number;
  controlDelta: number;
  powerDelta: number;
  wealthDelta: number;
  recklessnessDelta: number;
  fameDelta: number;
}

function clampRating(v: number): number {
  return Math.max(15, Math.min(99, v));
}

export const DUGOUT_DILEMMAS: readonly DugoutDilemma[] = [
  {
    id: 'scout_radar_barking_elbow',
    title: 'Radar Gun Behind the Screen',
    situation:
      'A Double-A regional crosschecker just clicked his Stalker gun on behind home plate, but your starter’s forearm went tight on that last slider.',
    choices: [
      {
        label: 'Hide the grimace, rub dirt on your fingers, and empty the tank for the scout.',
        riskTag: 'grit',
        resolve: (idx, pool, rng) => {
          const reck = (pool.recklessness[idx] ?? 50) / 100;
          const success = rng.next() < 0.48 + reck * 0.15;
          return success
            ? {
                narrativeResult: 'Touched 94 on the gun. The scout jotted two underlined notes—though your elbow throbs.',
                staminaDelta: -0.18,
                controlDelta: -2,
                powerDelta: 0,
                wealthDelta: 4,
                recklessnessDelta: 6,
                fameDelta: 11,
              }
            : {
                narrativeResult: 'Snapped off a hanger as the forearm seized; the scout snapped his notebook shut.',
                staminaDelta: -0.32,
                controlDelta: -8,
                powerDelta: 0,
                wealthDelta: 0,
                recklessnessDelta: 5,
                fameDelta: -6,
              };
        },
      },
      {
        label: 'Duck into the tunnel for an unlabeled clubhouse cortisone & amphetamine shot.',
        riskTag: 'substance',
        resolve: (idx, pool, rng) => {
          const caught = rng.next() < 0.25 + ((pool.fame[idx] ?? 30) / 100) * 0.2;
          return caught
            ? {
                narrativeResult: 'A beat writer spotted the trainer’s sharps tin through the cracked door. Rumors spread fast.',
                staminaDelta: 0.22,
                controlDelta: -4,
                powerDelta: 0,
                wealthDelta: -5,
                recklessnessDelta: 12,
                fameDelta: -10,
              }
            : {
                narrativeResult: 'Numbness kicks in within ninety seconds; pulse racing, arm feels weightless for now.',
                staminaDelta: 0.28,
                controlDelta: -2,
                powerDelta: 0,
                wealthDelta: -2,
                recklessnessDelta: 10,
                fameDelta: 4,
              };
        },
      },
      {
        label: 'Signal the skipper honestly and ice the forearm before tearing a ligament.',
        riskTag: 'discipline',
        resolve: () => ({
          narrativeResult: 'You hand the ball over intact. No headlines tonight, but you’ll still have an arm in July.',
          staminaDelta: 0.12,
          controlDelta: 2,
          powerDelta: 0,
          wealthDelta: 0,
          recklessnessDelta: -6,
          fameDelta: -2,
        }),
      },
    ],
  },
  {
    id: 'booster_cash_handshake',
    title: 'Car-Dealership Booster Envelope',
    situation:
      'Between innings, a local auto-lot owner leans over the dugout rail offering $800 cash in a grease-stained envelope if your cleanup hitter pulls one over the tin porch—or strikes out on cue.',
    choices: [
      {
        label: 'Pocket the envelope and swing out of your shoes for the porch.',
        riskTag: 'scandal',
        resolve: (idx, pool, rng) => {
          const exposed = rng.next() < 0.3 + ((pool.fame[idx] ?? 25) / 100) * 0.25;
          return exposed
            ? {
                narrativeResult: 'A fan filmed the handoff from Section B. League office is already calling the clubhouse phone.',
                staminaDelta: -0.05,
                controlDelta: 0,
                powerDelta: 3,
                wealthDelta: 8,
                recklessnessDelta: 14,
                fameDelta: -15,
              }
            : {
                narrativeResult: 'Bills folded into your cleat bag. Rent’s covered, though every uppercut swing feels heavier.',
                staminaDelta: -0.04,
                controlDelta: 0,
                powerDelta: 4,
                wealthDelta: 12,
                recklessnessDelta: 9,
                fameDelta: 2,
              };
        },
      },
      {
        label: 'Shove the envelope back and tell stadium security to walk him out.',
        riskTag: 'discipline',
        resolve: () => ({
          narrativeResult: 'The booster curses your bus stipend on the way up the concrete steps, but the dugout respects it.',
          staminaDelta: 0.04,
          controlDelta: 2,
          powerDelta: 1,
          wealthDelta: 0,
          recklessnessDelta: -7,
          fameDelta: 5,
        }),
      },
      {
        label: 'Tip off the local radio stringer to burn the booster on air.',
        riskTag: 'grit',
        resolve: (_idx, _pool, rng) => ({
          narrativeResult:
            rng.next() < 0.6
              ? 'Hank Mercer drops a veiled jab on the broadcast; the club avoids league heat and fans eat it up.'
              : 'The booster pulls his outfield fence ad check—management docks the meal money.',
          staminaDelta: 0,
          controlDelta: 0,
          powerDelta: 0,
          wealthDelta: -4,
          recklessnessDelta: 2,
          fameDelta: 8,
        }),
      },
    ],
  },
  {
    id: 'clubhouse_greenies_coffee',
    title: 'Two Pots in the Clubhouse',
    situation:
      'After a 9-hour overnight bus ride through West Texas, a veteran utility man sets down two tin coffee pots: one plain black, one laced with old-school "greenies."',
    choices: [
      {
        label: 'Pour a full cup from the laced pot to wake your bat speed up.',
        riskTag: 'substance',
        resolve: (_idx, _pool, rng) =>
          rng.next() < 0.65
            ? {
                narrativeResult: 'Hands twitch on the pine tar rag—fastballs look beach-ball sized, plate patience evaporates.',
                staminaDelta: 0.2,
                controlDelta: -5,
                powerDelta: 6,
                wealthDelta: 0,
                recklessnessDelta: 11,
                fameDelta: 0,
              }
            : {
                narrativeResult: 'Heart races at 140 BPM in the box; cold sweat blurs the slider spin.',
                staminaDelta: -0.12,
                controlDelta: -7,
                powerDelta: -3,
                wealthDelta: 0,
                recklessnessDelta: 11,
                fameDelta: -3,
              },
      },
      {
        label: 'Drink the plain black mud and tape your blisters.',
        riskTag: 'discipline',
        resolve: () => ({
          narrativeResult: 'Bitter as axle grease, but your eyes track the release window clean.',
          staminaDelta: 0.06,
          controlDelta: 2,
          powerDelta: 0,
          wealthDelta: 0,
          recklessnessDelta: -4,
          fameDelta: 1,
        }),
      },
      {
        label: 'Dump the laced pot down the shower drain in front of the rookies.',
        riskTag: 'grit',
        resolve: (_idx, _pool, rng) => ({
          narrativeResult:
            rng.next() < 0.55
              ? 'The veteran glares, but the 19-year-old arms breathe easier.'
              : 'Shoving match breaks out by the lockers before the skipper breaks it up.',
          staminaDelta: -0.03,
          controlDelta: 3,
          powerDelta: 1,
          wealthDelta: 0,
          recklessnessDelta: -5,
          fameDelta: 4,
        }),
      },
    ],
  },
  {
    id: 'bonus_baby_watch_flex',
    title: 'Released Bonus-Baby Tension',
    situation:
      'Your newly signed ex-affiliated prospect flashed a $14,000 gold watch in a clubhouse making $1,100 a month, and nobody backed him up on the last relay.',
    choices: [
      {
        label: 'Make him buy post-game steak dinners for the whole bus to clear the air.',
        riskTag: 'discipline',
        resolve: (idx, pool) => ({
          narrativeResult:
            (pool.wealth[idx] ?? 30) > 25
              ? 'Steaks on paper plates settle the clubhouse down; infield chatter returns.'
              : 'Card declines on the second tab—awkward silence, though the gesture registered.',
          staminaDelta: 0.08,
          controlDelta: 2,
          powerDelta: 2,
          wealthDelta: -8,
          recklessnessDelta: -4,
          fameDelta: 3,
        }),
      },
      {
        label: 'Let the veterans fine him in kangaroo court and pocket the clubhouse kitty.',
        riskTag: 'grit',
        resolve: () => ({
          narrativeResult: 'Tape around his locker and $200 in the jar—old-school bush-league justice.',
          staminaDelta: 0.04,
          controlDelta: 1,
          powerDelta: 1,
          wealthDelta: 3,
          recklessnessDelta: 2,
          fameDelta: 1,
        }),
      },
      {
        label: 'Ignore the rift and let him play angry.',
        riskTag: 'scandal',
        resolve: (_idx, _pool, rng) => ({
          narrativeResult:
            rng.next() < 0.45
              ? 'He channels the spite into blistering exit velocity.'
              : 'Frosty communication up the middle leaves nobody covering second.',
          staminaDelta: -0.05,
          controlDelta: -4,
          powerDelta: 4,
          wealthDelta: 0,
          recklessnessDelta: 7,
          fameDelta: -2,
        }),
      },
    ],
  },
  {
    id: 'backstop_heckler_chirp',
    title: 'Drunk Heckler Behind On-Deck Circle',
    situation:
      'A sunburned regular pressed against the chain-link mesh has been reading your hitter’s overdue child-support rumor through a megaphone for three straight innings.',
    choices: [
      {
        label: 'Keep your eyes on the pine tar and let the next line drive shut him up.',
        riskTag: 'discipline',
        resolve: () => ({
          narrativeResult: 'Stone-cold focus at the dish; the dugout nods.',
          staminaDelta: 0.03,
          controlDelta: 3,
          powerDelta: 2,
          wealthDelta: 0,
          recklessnessDelta: -5,
          fameDelta: 3,
        }),
      },
      {
        label: 'Slam your ash bat into the chain-link inches from his fingers.',
        riskTag: 'scandal',
        resolve: (_idx, _pool, rng) =>
          rng.next() < 0.5
            ? {
                narrativeResult: 'He spills his tallboy scrambling backward—crowd roars, umpire issues a final bench warning.',
                staminaDelta: 0.05,
                controlDelta: -3,
                powerDelta: 5,
                wealthDelta: -2,
                recklessnessDelta: 12,
                fameDelta: 7,
              }
            : {
                narrativeResult: 'Crew chief slaps you with an automatic $150 league fine between frames.',
                staminaDelta: -0.05,
                controlDelta: -5,
                powerDelta: 0,
                wealthDelta: -6,
                recklessnessDelta: 12,
                fameDelta: -6,
              },
      },
      {
        label: 'Toss a scuffed batting-practice ball to his kid sitting two seats over.',
        riskTag: 'grit',
        resolve: () => ({
          narrativeResult: 'The kid beams, and the rest of the row tells the megaphone guy to sit down.',
          staminaDelta: 0.05,
          controlDelta: 2,
          powerDelta: 1,
          wealthDelta: 0,
          recklessnessDelta: -4,
          fameDelta: 6,
        }),
      },
    ],
  },
  {
    id: 'corked_ash_bat_rack',
    title: 'Cracked Ash & the Heavy Barrel',
    situation:
      'Your gamer cracked at the handle on an inside sinker. Only two bats in the rack match your 34-inch weight: a dead waterlogged maple, and a "doctored" training barrel someone left unmarked.',
    choices: [
      {
        label: 'Grab the unmarked doctored barrel and pray it doesn’t splinter.',
        riskTag: 'scandal',
        resolve: (_idx, _pool, rng) =>
          rng.next() < 0.35
            ? {
                narrativeResult: 'Sawdust and superballs spill down the baseline on a jammed check-swing—instant humiliation.',
                staminaDelta: -0.06,
                controlDelta: -4,
                powerDelta: -4,
                wealthDelta: -5,
                recklessnessDelta: 15,
                fameDelta: -14,
              }
            : {
                narrativeResult: 'Ball jumps off the barrel with an eerie hollow thwack; nobody checks the grain.',
                staminaDelta: 0.02,
                controlDelta: 0,
                powerDelta: 7,
                wealthDelta: 0,
                recklessnessDelta: 10,
                fameDelta: 5,
              },
      },
      {
        label: 'Choke up half an inch on a teammate’s clean 33-inch ash.',
        riskTag: 'discipline',
        resolve: () => ({
          narrativeResult: 'Shorter lever trades raw loft for crisp barrel control.',
          staminaDelta: 0.02,
          controlDelta: 4,
          powerDelta: -2,
          wealthDelta: 0,
          recklessnessDelta: -4,
          fameDelta: 1,
        }),
      },
      {
        label: 'Wrap athletic tape over your cracked gamer’s handle for one last AB.',
        riskTag: 'grit',
        resolve: (_idx, _pool, rng) => ({
          narrativeResult:
            rng.next() < 0.55
              ? 'Stings your palms like winter iron, but the sweet spot holds together.'
              : 'Buzzes your hands numb on the first foul off the label.',
          staminaDelta: -0.04,
          controlDelta: 1,
          powerDelta: 1,
          wealthDelta: 0,
          recklessnessDelta: 3,
          fameDelta: 2,
        }),
      },
    ],
  },
];

export function resolveDugoutChoice(
  dilemma: DugoutDilemma,
  choiceIndex: number,
  athleteIdx: number,
  pool: RosterPool,
  rng: SeededRng,
): DugoutResolution {
  const choice = dilemma.choices[choiceIndex] ?? dilemma.choices[0];
  const res = choice.resolve(athleteIdx, pool, rng);

  pool.stamina[athleteIdx] = Math.max(0.1, Math.min(1.0, (pool.stamina[athleteIdx] ?? 1) + res.staminaDelta));
  pool.pitchControl[athleteIdx] = clampRating((pool.pitchControl[athleteIdx] ?? 60) + res.controlDelta);
  pool.power[athleteIdx] = clampRating((pool.power[athleteIdx] ?? 60) + res.powerDelta);
  pool.wealth[athleteIdx] = clampRating((pool.wealth[athleteIdx] ?? 25) + res.wealthDelta);
  pool.recklessness[athleteIdx] = clampRating((pool.recklessness[athleteIdx] ?? 40) + res.recklessnessDelta);
  pool.fame[athleteIdx] = clampRating((pool.fame[athleteIdx] ?? 25) + res.fameDelta);

  return res;
}
```

- [ ] **Step 4: Run `dugout-events.test.ts` and verify PASS**

Run: `npx vitest run tests/events/dugout-events.test.ts`
Expected: `1 passed (2)` with exit code `0`.

- [ ] **Step 5: Commit Task 10**

```powershell
git add src/events/field-audio.ts src/events/hank-mercer-booth.ts src/events/dugout-events.ts tests/events/dugout-events.test.ts
git commit -m "feat(events): add Hank Mercer booth announcer, field audio, and 3-choice gritty dugout dilemmas"
```

---

### Task 11: Master Game Loop Integration (`src/main.ts`), Mode Router & Multi-Camera Playwright Visual Grading Suite

**Owner:** Gemini 4 Carbon  
**Files:**
- Create: `src/main.ts`
- Create: `playwright.config.ts`
- Test: `tests/e2e/visual-grading.spec.ts`

- [ ] **Step 1: Implement `src/main.ts` connecting `120 Hz` Sim Core, `FieldScene3D`, `BroadcastHud`, `InputController`, `HankMercerBooth`, and `DugoutEventEngine`**

Write `src/main.ts`:
```ts
import './ui/styles.css';
import {
  DUGOUT_DILEMMAS,
  DugoutDilemma,
  resolveDugoutChoice,
} from './events/dugout-events';
import { FieldAudioEngine } from './events/field-audio';
import { formatHankMercerCall } from './events/hank-mercer-booth';
import { CameraMode } from './render/camera-director';
import { FieldScene3D } from './render/field-scene';
import { QualityPresetName } from './render/quality-manager';
import {
  PitchState,
  SIM_DT,
  computeBallAerodynamicAccel,
  createPitchDelivery,
  stepPitchBallistics,
} from './sim/ballistics';
import { resolveBatBallContact } from './sim/bat-contact';
import { createDefaultClubs } from './sim/clubs-data';
import { DIAMOND_METERS, Vec3, vec3Add, vec3Scale } from './sim/coordinates';
import { classifyGroundSurface, computeSurfaceBounce } from './sim/dirt-fielding';
import { createSeededRng } from './sim/rng';
import { GameMode, MatchRulesEngine, MatchSimSnapshot, StadiumId } from './sim/rules-engine';
import { BroadcastHud } from './ui/broadcast-hud';
import { InputController } from './ui/input-controller';

interface BattedFlightState {
  pos: Vec3;
  vel: Vec3;
  spinAxis: Vec3;
  spinRpm: number;
  peakHeightY: number;
  elapsedSec: number;
  exitVelocityMph: number;
  launchAngleDeg: number;
  bouncedOnGround: boolean;
  isBadHop: boolean;
  hitWall: boolean;
  isOverFence: boolean;
}

function bootstrapRedDirt(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud-root');
  if (!canvas || !hudRoot) throw new Error('Missing #scene-canvas or #hud-root in index.html');

  const { pool, clubs } = createDefaultClubs();
  const [homeClub, awayClub] = clubs;
  const rng = createSeededRng(20261130);
  const audio = new FieldAudioEngine();

  let currentMode: GameMode = 'exhibition_1p';
  let currentStadium: StadiumId = 'washita_municipal';
  let rules = new MatchRulesEngine({
    mode: currentMode,
    stadiumId: currentStadium,
    awayClub,
    homeClub,
    pool,
    seed: 20261130,
  });

  const scene3d = new FieldScene3D(canvas, pool, awayClub, homeClub, currentStadium);
  let activePitch: PitchState | null = null;
  let activeBatted: BattedFlightState | null = null;
  let pendingSwing: { power: boolean; triggeredAtSec: number } | null = null;
  let ballRenderPos: Vec3 = [0, DIAMOND_METERS.moundHeightY + 1.6, DIAMOND_METERS.pitchReleaseZ];
  let lastPitchMph = 90.0;
  let boothCaption = 'Hank Mercer: Sun’s baking the Washita red clay—play ball.';
  let activeDilemma: DugoutDilemma | null = null;
  let controllerWarning: string | null = null;
  let lastTrackedHalfInning = '1-top';
  let dilemmaCursor = 0;

  const triggerPitch = (): void => {
    if (activePitch || activeBatted || activeDilemma) return;
    if (currentMode === 'fielding_drill') {
      const sprayRad = (rng.next() * 2 - 1) * 0.58;
      const speedMps = 34 + rng.next() * 11;
      const launchRad = ((-2 + rng.next() * 18) * Math.PI) / 180;
      audio.playWoodBatCrack(speedMps * 2.237);
      scene3d.setCameraMode('fielding_follow');
      activeBatted = {
        pos: [0, 0.88, -0.2],
        vel: [
          Math.cos(launchRad) * speedMps * Math.sin(sprayRad),
          Math.sin(launchRad) * speedMps,
          -Math.cos(launchRad) * speedMps * Math.cos(sprayRad),
        ],
        spinAxis: [1, 0, 0],
        spinRpm: 1650,
        peakHeightY: 0.88,
        elapsedSec: 0,
        exitVelocityMph: speedMps * 2.237,
        launchAngleDeg: (launchRad * 180) / Math.PI,
        bouncedOnGround: false,
        isBadHop: false,
        hitWall: false,
        isOverFence: false,
      };
      return;
    }
    const snap = rules.getSnapshot();
    const pIdx = snap.currentPitcherIndex;
    const pMeta = pool.getMeta(pIdx);
    const aiChoice = rules.chooseAiPitch();
    const isHumanPitching =
      currentMode === 'exhibition_2p' ? !snap.isTopInning : snap.isTopInning;

    const targetXY = isHumanPitching ? input.getPlayer1Aim() : aiChoice.targetPlateXY;
    const pitchType = isHumanPitching ? input.currentPitchSelection : aiChoice.pitchType;

    activePitch = createPitchDelivery({
      pitchType,
      throws: pMeta.throws,
      targetPlateXY: targetXY,
      velocityRating: pool.pitchVelocity[pIdx] ?? 80,
      breakRating: pool.pitchBreak[pIdx] ?? 75,
      controlRating: pool.pitchControl[pIdx] ?? 70,
      stamina: pool.stamina[pIdx] ?? 1.0,
      effort: 0.88,
      rng,
    });
    pool.applyPitchFatigue(pIdx, 0.88);
    lastPitchMph = activePitch.releaseMph;
    pendingSwing = null;
    scene3d.triggerPitchAnimation();
    refreshHud();
  };

  const triggerSwing = (power: boolean): void => {
    if (activeDilemma) return;
    if (!activePitch && !activeBatted) {
      triggerPitch();
      return;
    }
    if (activePitch && !pendingSwing) {
      pendingSwing = { power, triggeredAtSec: activePitch.elapsedSec };
      scene3d.triggerSwingAnimation();
    }
  };

  const input = new InputController(window, () => {
    controllerWarning = 'Gamepad disconnected — keyboard active';
    refreshHud();
  });

  input.bindActionHandler((_player, power) => {
    triggerSwing(power);
  });

  const resetMatch = (mode: GameMode, stadiumId: StadiumId): void => {
    currentMode = mode;
    currentStadium = stadiumId;
    activePitch = null;
    activeBatted = null;
    pendingSwing = null;
    activeDilemma = null;
    rules = new MatchRulesEngine({
      mode,
      stadiumId,
      awayClub,
      homeClub,
      pool,
      seed: 20261130,
    });
    scene3d.loadStadium(stadiumId);
    scene3d.rebuildActiveAthletes(true);
    scene3d.setCameraMode(mode === 'fielding_drill' ? 'fielding_follow' : 'batter', true);
    boothCaption =
      stadiumId === 'ironworks_fairgrounds'
        ? 'Hank Mercer: Floodlights humming over the 312-foot tin porch at Ironworks.'
        : 'Hank Mercer: Sun’s baking the Washita red clay—play ball.';
    refreshHud();
  };

  const hud = new BroadcastHud(hudRoot, pool, awayClub, homeClub, {
    onSelectMode: (m) => resetMatch(m, currentStadium),
    onSelectStadium: (s) => resetMatch(currentMode, s),
    onSelectCamera: (c) => {
      scene3d.setCameraMode(c);
      refreshHud();
    },
    onSelectQuality: (q) => {
      scene3d.setQualityPreset(q);
      refreshHud();
    },
    onPitchAction: () => triggerPitch(),
    onSwingAction: (power) => triggerSwing(power),
    onDugoutChoice: (choiceIdx) => {
      if (!activeDilemma) return;
      const snap = rules.getSnapshot();
      const res = resolveDugoutChoice(
        activeDilemma,
        choiceIdx,
        snap.currentPitcherIndex,
        pool,
        rng,
      );
      boothCaption = `Clubhouse: ${res.narrativeResult}`;
      activeDilemma = null;
      refreshHud();
    },
  });

  function refreshHud(): void {
    hud.render(rules.getSnapshot(), {
      aimXY: input.getPlayer1Aim(),
      selectedPitch: input.currentPitchSelection,
      lastPitchMph,
      boothCaption,
      quality: scene3d.currentPreset,
      cameraMode: scene3d.cameraDirector.currentMode,
      activeDilemma,
      controllerWarning,
    });
  }

  function stepFixed120Hz(): void {
    const snap = rules.getSnapshot();
    if (activePitch) {
      activePitch = stepPitchBallistics(activePitch, SIM_DT);
      ballRenderPos = activePitch.pos;

      // Evaluate batter swing or AI swing at plate plane
      const bIdx = snap.currentBatterIndex;
      const bMeta = pool.getMeta(bIdx);
      const isAiBatting = currentMode === 'exhibition_1p' && snap.isTopInning;
      if (isAiBatting && !pendingSwing && activePitch.pos[2] >= -3.8 && activePitch.isStrikeZone) {
        pendingSwing = { power: (pool.power[bIdx] ?? 60) > 72, triggeredAtSec: activePitch.elapsedSec + 0.085 };
        scene3d.triggerSwingAnimation();
      }

      if (pendingSwing) {
        const aimXY = isAiBatting ? [activePitch.plateX, activePitch.plateY] as const : input.getPlayer1Aim();
        const timingOffsetMs = (pendingSwing.triggeredAtSec - activePitch.elapsedSec) * 1000;
        const contact = resolveBatBallContact({
          ballPrevPos: activePitch.prevPos,
          ballPos: activePitch.pos,
          ballVel: activePitch.vel,
          swingPlaneZ: -0.2159,
          batSweetSpotXY: aimXY,
          timingOffsetMs,
          batterHands: bMeta.bats === 'L' ? 'L' : 'R',
          swingType: pendingSwing.power ? 'power' : 'contact',
          contactRating: pool.contact[bIdx] ?? 65,
          powerRating: pool.power[bIdx] ?? 65,
        });

        if (contact.outcome === 'fair_or_foul_in_play') {
          audio.playWoodBatCrack(contact.exitVelocityMph);
          scene3d.cameraDirector.triggerContactImpulse();
          scene3d.setCameraMode('fielding_follow');
          activeBatted = {
            pos: contact.contactPoint,
            vel: contact.exitVel,
            spinAxis: contact.battedSpinAxis,
            spinRpm: contact.battedSpinRpm,
            peakHeightY: contact.contactPoint[1],
            elapsedSec: 0,
            exitVelocityMph: contact.exitVelocityMph,
            launchAngleDeg: contact.launchAngleDeg,
            bouncedOnGround: false,
            isBadHop: false,
            hitWall: false,
            isOverFence: false,
          };
          activePitch = null;
          pendingSwing = null;
          return;
        }
        if (contact.outcome === 'foul_tip') {
          audio.playMittPop();
          const ev = rules.recordFoulBall(false);
          finalizePlay(ev);
          return;
        }
      }

      if (activePitch.pos[2] >= 1.15) {
        audio.playMittPop();
        const ev = pendingSwing
          ? rules.recordSwingingStrike(false)
          : rules.recordCalledPitch(activePitch.isStrikeZone);
        finalizePlay(ev);
      }
      return;
    }

    if (activeBatted) {
      const acc = computeBallAerodynamicAccel(
        activeBatted.vel,
        activeBatted.spinAxis,
        activeBatted.spinRpm,
      );
      const nextVel = vec3Add(activeBatted.vel, vec3Scale(acc, SIM_DT));
      const nextPos = vec3Add(activeBatted.pos, vec3Scale(nextVel, SIM_DT));
      activeBatted.vel = nextVel;
      activeBatted.pos = nextPos;
      activeBatted.elapsedSec += SIM_DT;
      activeBatted.peakHeightY = Math.max(activeBatted.peakHeightY, nextPos[1]);
      ballRenderPos = nextPos;

      // Check stadium outfield wall collision / home run clearance
      const horizDist = Math.hypot(nextPos[0], nextPos[2]);
      const sprayRad = Math.atan2(nextPos[0], -nextPos[2]);
      if (nextPos[2] < -10 && Math.abs(sprayRad) <= Math.PI / 4) {
        const wall = scene3d.stadium.getWallAtSprayRad(sprayRad);
        if (horizDist >= wall.distanceMeters) {
          if (!activeBatted.bouncedOnGround && nextPos[1] > wall.wallHeightMeters) {
            activeBatted.isOverFence = true;
            const ev = rules.resolveBattedBallPlay({
              landingSpot: nextPos,
              peakHeightY: activeBatted.peakHeightY,
              hangTimeSec: activeBatted.elapsedSec,
              exitVelocityMph: activeBatted.exitVelocityMph,
              launchAngleDeg: activeBatted.launchAngleDeg,
              isOverFence: true,
              hitWall: false,
            });
            finalizePlay(ev);
            return;
          }
          activeBatted.hitWall = true;
          if (wall.surfaceZone === 'corrugated_tin_wall') audio.playTinWallBang();
          activeBatted.vel = [-nextVel[0] * 0.45, nextVel[1] * 0.4, -nextVel[2] * 0.45];
        }
      }

      // Ground bounce on red clay / Bermuda grass
      if (nextPos[1] <= DIAMOND_METERS.ballRadius && nextVel[1] < 0) {
        const zone = classifyGroundSurface(nextPos);
        const bounce = computeSurfaceBounce(
          nextVel,
          zone,
          scene3d.stadium.clayRoughness,
          rng,
        );
        activeBatted.pos = [nextPos[0], DIAMOND_METERS.ballRadius + 0.005, nextPos[2]];
        activeBatted.vel = bounce.vel;
        activeBatted.bouncedOnGround = true;
        if (bounce.isBadHop) activeBatted.isBadHop = true;
      }

      const speedSq = nextVel[0] ** 2 + nextVel[1] ** 2 + nextVel[2] ** 2;
      if ((activeBatted.bouncedOnGround && activeBatted.elapsedSec > 1.85) || speedSq < 9 || activeBatted.elapsedSec > 6.5) {
        const ev = rules.resolveBattedBallPlay({
          landingSpot: activeBatted.pos,
          peakHeightY: activeBatted.peakHeightY,
          hangTimeSec: activeBatted.elapsedSec,
          exitVelocityMph: activeBatted.exitVelocityMph,
          launchAngleDeg: activeBatted.launchAngleDeg,
          isOverFence: false,
          hitWall: activeBatted.hitWall,
          isBadHop: activeBatted.isBadHop,
        });
        finalizePlay(ev);
      }
    }
  }

  function finalizePlay(ev: ReturnType<MatchRulesEngine['recordCalledPitch']>): void {
    activePitch = null;
    activeBatted = null;
    pendingSwing = null;
    ballRenderPos = [0, DIAMOND_METERS.moundHeightY + 1.6, DIAMOND_METERS.pitchReleaseZ];

    boothCaption = formatHankMercerCall(ev, pool);
    audio.speakBoothLine(boothCaption);

    const postSnap = rules.getSnapshot();
    const halfKey = `${postSnap.inning}-${postSnap.isTopInning ? 'top' : 'bot'}`;
    if (halfKey !== lastTrackedHalfInning) {
      lastTrackedHalfInning = halfKey;
      scene3d.rebuildActiveAthletes(postSnap.isTopInning);
      if (postSnap.inning >= 2 && postSnap.isTopInning) {
        activeDilemma = DUGOUT_DILEMMAS[dilemmaCursor % DUGOUT_DILEMMAS.length]!;
        dilemmaCursor++;
      }
    } else {
      scene3d.resetPlayPoses();
    }

    if (scene3d.cameraDirector.currentMode === 'fielding_follow' && currentMode !== 'fielding_drill') {
      scene3d.setCameraMode('batter');
    }
    refreshHud();
  }

  // Expose deterministic debug & grading hook for Playwright visual verification
  (window as unknown as Record<string, unknown>).__RED_DIRT_DEBUG__ = {
    getSnapshot: (): MatchSimSnapshot => rules.getSnapshot(),
    setStadium: (id: StadiumId) => resetMatch(currentMode, id),
    setCamera: (mode: CameraMode) => {
      scene3d.setCameraMode(mode, true);
      refreshHud();
    },
    setQuality: (q: QualityPresetName) => {
      scene3d.setQualityPreset(q);
      refreshHud();
    },
    openSampleDugoutDilemma: () => {
      activeDilemma = DUGOUT_DILEMMAS[0]!;
      refreshHud();
    },
    triggerPitch,
    triggerSwing,
  };

  refreshHud();

  let lastTime = performance.now();
  let accumulator = 0;
  const tick = (now: number): void => {
    const frameDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    input.stepReticles(frameDt);
    accumulator += frameDt;
    while (accumulator >= SIM_DT) {
      stepFixed120Hz();
      accumulator -= SIM_DT;
    }

    scene3d.syncSnapshot(rules.getSnapshot(), ballRenderPos, frameDt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

bootstrapRedDirt();
```

- [ ] **Step 2: Configure Playwright & write the Multi-Camera Visual Grading E2E Suite (`playwright.config.ts`, `tests/e2e/visual-grading.spec.ts`)**

Write `playwright.config.ts`:
```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    },
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
```

Write `tests/e2e/visual-grading.spec.ts`:
```ts
import { expect, test } from '@playwright/test';

test('renders realistic ballplayers, both stadiums, broadcast HUD, and 3-choice dugout dilemma with 0 errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');
  await expect(page.locator('.rd-brand')).toContainText('RED DIRT');
  await expect(page.locator('.rd-scorebug')).toContainText('WSH');

  // Capture Washita Municipal (Day) — Batter & Pitcher Broadcast angles
  await page.screenshot({ path: 'test-results/01-washita-batter-integrated.png' });

  await page.evaluate(() => {
    const dbg = (window as unknown as { __RED_DIRT_DEBUG__: Record<string, (...a: unknown[]) => void> }).__RED_DIRT_DEBUG__;
    dbg.setQuality('ultra');
    dbg.setCamera('pitcher');
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/02-washita-pitcher-ultra.png' });

  // Capture Ironworks Fairgrounds (Twilight Floodlights + 18ft Tin Porch)
  await page.evaluate(() => {
    const dbg = (window as unknown as { __RED_DIRT_DEBUG__: Record<string, (...a: unknown[]) => void> }).__RED_DIRT_DEBUG__;
    dbg.setStadium('ironworks_fairgrounds');
    dbg.setCamera('broadcast_high');
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/03-ironworks-twilight-broadcast.png' });

  // Verify live pitch delivery + 3-choice Clubhouse Dilemma modal
  await page.evaluate(() => {
    const dbg = (window as unknown as { __RED_DIRT_DEBUG__: Record<string, (...a: unknown[]) => void> }).__RED_DIRT_DEBUG__;
    dbg.triggerPitch();
    dbg.openSampleDugoutDilemma();
  });
  await expect(page.locator('.rd-choice-btn')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/04-dugout-dilemma-modal.png' });

  expect(errors).toEqual([]);
});
```

- [ ] **Step 3: Build production bundle and run unit + visual verification (requesting user permission before full test suite per `<user_rules>`)**

Run:
```powershell
npm run build
npx vitest run
npx playwright test
```
Expected: `tsc --noEmit && vite build` exits `0`, all `vitest` unit suites PASS, and `visual-grading.spec.ts` outputs all 4 reference grading screenshots in `test-results/` with `0` console/WebGL errors.

- [ ] **Step 4: Commit Task 11**

```powershell
git add src/main.ts playwright.config.ts tests/e2e/visual-grading.spec.ts
git commit -m "feat(game): integrate 120Hz sim loop, 3D stadiums, HUD, and Playwright visual grading suite"
```
