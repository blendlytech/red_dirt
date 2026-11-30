# Red Dirt — Milestone 1 Design Specification

**Date:** 2026-11-30  
**Studio:** Blendly.Tech  
**App ID / Namespace:** `tech.blendly.reddirt`  
**Target Platform:** Steam (Windows / Linux / Steam Deck via Electron + `steamworks.js`)  
**Reference Benchmark:** *Bush League Baseball* (Steam App `5176070`) — Serious, Realistic Reimagining  

---

## 1. Product Vision & Scope Decomposition

**Red Dirt** reimagines *Bush League Baseball*'s accessible, physics-driven, error-prone minor-league baseball formula as a grounded, visually realistic independent-league baseball game. Cartoon bobbleheads and slapstick go-karts are replaced with **anatomically accurate (`1:7.5–1:8` head-to-body) 3D ballplayers**, **2K photorealistic scouting portraits**, **PBR regional ballparks** with rutted red-clay infields, **deadpan booth commentary**, and **gritty clubhouse/dugout dilemmas**.

### Multi-Milestone Roadmap
* **Milestone 1 (This Specification — Core Graded Showcase):**
  * Full 9-inning playable baseball (`1P vs. AI`, `2P Local Shared Keyboard / XInput Gamepads`).
  * Dedicated `Batting Practice`, `Fielding & Baserunning Drill`, and `Home Run Derby` modes.
  * Deterministic `120 Hz` swept-ballistics pitching, wood-bat contact, rough red-clay bad hops, and rating-driven fielding/throwing mechanics.
  * 2 distinct PBR regional stadiums: **Washita County Municipal Field** (afternoon hard sun) and **Ironworks Fairgrounds Park** (twilight halogen floodlights).
  * 2 complete 15-man independent clubs (30 athletes) with skinned `1:7.5` `.glb` on-field rigs, progressive uniform dirt wear, and 2K photorealistic sideline portraits.
  * Regional-cable TV broadcast HUD, 4 dynamic camera rigs, booth announcer **"Hank Mercer"**, and decoupled 3-choice gritty dugout events.
* **Milestone 2 (Subsequent Spec):** 3D Modular Ballpark Builder + Custom Club & Create-a-Player Studio.
* **Milestone 3 (Subsequent Spec):** Full Pennant Season → Championship Series + Production `app.asar` Steamworks Installer.

---

## 2. Runtime Stack, Budget & Hardware Targets

### 2.1 Core Technology Stack
* **3D Engine:** `Three.js` (WebGL2 baseline with WebGPU upgrade path), `GLTFLoader` + `AnimationMixer`.
* **Language & Build:** `TypeScript 5.x` (strict mode), `Vite` bundler, `Vitest` deterministic test runner.
* **Desktop / Steam Runtime:** `Electron` packaged via `electron-builder` with `asar: true` (embedding `.glb` rigs/animations inside `app.asar` to satisfy Adobe Mixamo commercial distribution rules) + `steamworks.js` adapter interface.
* **Upfront Asset Spend:** `$0.00` (using Mixamo royalty-free mocap rigs, CC0 PBR textures from Poly Haven/AmbientCG, procedural/scripted equipment meshes, and Gemini Pro 2K portrait generation; `$100` cash budget held in reserve).

### 2.2 Hardware Performance Tiers
Auto-detected at startup via WebGL renderer strings (`Intel UHD Graphics 605` defaults to `integrated`) and user-selectable at any time in the HUD/Settings menu:

| Setting | `integrated` (Baseline: N5030 / UHD 605 / 8 GB RAM) | `balanced` (Steam Deck / Mid-Range) | `ultra` (Desktop dGPU / Grading Captures) |
| :--- | :--- | :--- | :--- |
| **Pixel Ratio Cap** | `1.0` | `1.5` | `2.0` |
| **Lighting & Shadows** | Pre-baked lightmaps + planar contact shadows | `1024px` PCF directional shadow map | `2048px` soft shadow cascades + floodlight cones |
| **Crowd Geometry** | Seated billboard atlas cards | Low-poly instanced spectators | High-density instanced 3D spectators |
| **Post-Processing & FX** | Disabled (`<600 MB` total process memory) | Cleat dust bursts | ACES tone mapping, bloom, red-clay slide clouds |
| **Target Frame Rate** | `60 FPS` @ `1280x720` / `1366x768` | `60 FPS` @ `1280x800` | `60–144 FPS` @ `1920x1080+` |

---

## 3. Architecture & Module Boundaries

The codebase enforces strict unidirectional separation of concerns across four isolated directories under `src/`:

```text
c:/Users/DELL/red_dirt/
├── electron/                 # Main process, fullscreen/gamepad flags, steamworks.js bridge
├── public/assets/            # .glb rigs/clips, PBR texture maps, 2K portraits, audio banks
├── src/
│   ├── sim/                  # Pure TS 120 Hz baseball physics & rules (ZERO DOM/Three imports)
│   ├── render/               # Three.js PBR stadiums, 1:7.5 .glb athletes, cameras, GPU presets
│   ├── ui/                   # Broadcast scorebug, strike zone, scouting cards, menus, inputs
│   ├── events/               # Hank Mercer booth audio/captions & 3-choice gritty dugout engine
│   └── main.ts               # Game loop coordinator & mode router
└── tests/                    # Vitest physics/rules unit suite & Playwright visual capture specs
```

### 3.1 `src/sim/` — Deterministic Simulation Core (`120 Hz`)
* **Structure-of-Arrays Roster Store (`roster-pool.ts`):**
  * Stores up to `512` players in contiguous typed arrays (`Float32Array` for `0..100` ratings and `0..1` fatigue/morale scalars; `Uint16Array` for career/game counting stats) to eliminate GC pauses and scale cleanly into Pennant seasons.
  * Core attributes: `contact`, `power`, `plateVision`, `runSpeed`, `fieldingHands`, `fieldingRange`, `armStrength`, `armAccuracy`, `pitchVelocity`, `pitchBreak`, `pitchControl`, `stamina`, plus narrative-linked internal attributes `wealth`, `recklessness`, and `fame`.
* **Swept Pitch Ballistics (`ballistics.ts`):**
  * Integrates gravity $\mathbf{g}$, quadratic aerodynamic drag, and 3D Magnus spin force $\mathbf{F}_M = S(\boldsymbol{\omega} \times \mathbf{v})$ at fixed `dt = 1 / 120 s` (`8.33 ms`).
  * Supports 5 realistic pitch types (`4-Seam Fastball`, `2-Seam Sinker`, `12-6 Curveball`, `Slider`, `Circle Changeup`).
  * Pitcher `stamina` decay reduces spin rate (flattening break) and expands the release-angle scatter cone, organically creating wild pitches and hung breaking balls when managers leave tired arms in too long.
* **Wood-Bat Contact Model (`bat-contact.ts`):**
  * Uses continuous swept line-segment collision between the moving `6.6 cm` ash/maple barrel sweet spot and the ball path so `98 mph` (`43.8 m/s`) fastballs never tunnel between frames.
  * Computes exit velocity (`<= 116 mph` realistic wood-bat ceiling), horizontal spray angle (from swing timing offset in milliseconds), and vertical launch angle + backspin/topspin (from barrel elevation relative to ball center).
* **Rough Red-Clay Bounce & Fielding (`dirt-fielding.ts`):**
  * Each stadium defines zone surface properties (`infield_red_clay`, `outfield_bermuda`, `warning_track`, `timber_wall`, `corrugated_tin_wall`, `chain_link`).
  * Ground balls striking `infield_red_clay` sample a seeded PRNG perturbation scaled by `clayRoughness` (`±4°–12°` horizontal/vertical deflection), producing realistic minor-league bad hops off pebbles and cleat ruts.
  * Fielder intercept resolution checks `fieldingRange` (first-step reaction delay + top sprint speed) and `fieldingHands` against hop velocity: `Clean Transfer`, `Chest Knock-Down` (ball drops in front, runner safe on close Bang-Bang plays), or `Booted Error` (deflects into shallow grass).
  * Throwing uses an active hold-and-release meter (`armStrength` governs velocity; `armAccuracy` + meter release governs target scatter, allowing wide throws that pull the first baseman off the bag).
* **Rules & AI (`rules-engine.ts`):**
  * Enforces regulation 9-inning + extra-inning baseball rules: balls, strikes, foul-tip third strikes, bunt foul third strikes, infield fly rule, force vs. tag outs, fly-ball tag-up retouch requirements, double plays, and bullpen substitutions.
  * Includes pitch-count-aware AI pitching/batting/baserunning so `1P vs. AI` plays like an authentic independent-league club.

### 3.2 `src/render/` — 3D PBR Graphics & `1:7.5` Athlete Pipeline
* **Realistic Athlete Rigs (`athlete-rig.ts`):**
  * All 18 active fielders/batters/runners use realistic `1.80 m–1.92 m` (`5'11"–6'4"`) athletic humanoid meshes with `headHeight / totalHeight` strictly between `0.125` and `0.133` (`1:7.5–1:8`).
  * **Automated Proportion Guard:** `verifyRealisticProportions()` measures `HeadTop` to `Neck` world distance against full bounds on load and throws a hard validation error if `ratio > 0.155`, guaranteeing zero bobblehead or exaggerated head proportions.
  * **Skeletal Animation Blending:** `THREE.AnimationMixer` crossfades Mixamo mocap clips (`idle_ready`, `pitch_windup`, `pitch_stretch`, `bat_stance`, `bat_swing_follow`, `field_crouch`, `grounder_scoop`, `overhand_throw`, `full_sprint`, `dirt_slide`).
  * **Equipment & Uniform Shader:** Bone sockets attach scaled 3D baseball caps, ear-flap batting helmets, wood bats, leather gloves, and catcher's mask/chest protector. Custom `onBeforeCompile` PBR uniform shader renders matte cotton/poly fabric roughness, club primary/trim colors, jersey numbers, diverse skin tones, and a **progressive `uRedClayStain` mask** that dirties pants/jerseys after slides or dives.
* **Two Realistic Regional Stadiums (`src/render/stadiums/`):**
  1. **Washita County Municipal Field (Day — 4:00 PM Sun):** Sun-baked Oklahoma red-clay infield (`clayRoughness = 0.65`) with CC0 normal/roughness/AO maps, alternating mowed Bermuda grass stripes, `330' LF / 402' CF / 325' RF` weathered green timber outfield wall with faded local hardware/feed store signage, galvanized chain-link backstop, covered concrete grandstand, and manual tin scoreboard.
  2. **Ironworks Fairgrounds Park (Twilight — 8:15 PM Floodlights):** Compact industrial ballpark (`clayRoughness = 0.50`) featuring `340' LF / 408' CF / 312' RF` brick & corrugated-tin outfield walls with an `18'` high right-field tin screen, 6 steel halogen light towers casting overlapping light pools, foul-territory bullpen mounds, and warm twilight sky haze.
* **Broadcast Camera Director (`camera-director.ts`):**
  * 4 selectable + context-switching cameras with spring-damped transitions: `BatterView` (tight behind-home catcher/umpire framing), `PitcherView` (elevated behind-mound TV broadcast), `BroadcastHigh` (panoramic home-plate press box), and `FieldingFollow` (dynamic ball-and-runner pursuit camera).

### 3.3 `src/ui/` — Broadcast HUD, Photorealistic Portraits & Controls
* **2K Photorealistic Player Portraits:**
  * Generated via the Gemini image pipeline using a unified 35mm sideline sports-photography art direction (natural facial proportions, sweat sheen, eye black, sun squint, weathered caps and buttoned jerseys). Displayed with smooth crossfade transitions on at-bat lower-thirds, pitching matchup cards, and dugout roster management screens.
* **Regional-Cable Broadcast HUD:**
  * Crisp lower-right scorebug (team abbreviations/colors, inning arrow, outs LEDs, base occupancy diamond, count, pitch type + radar gun MPH, pitch count/stamina bar).
  * Subtle strike-zone frame with post-pitch ball trail + swing feedback badge (`Early / Good / Late`, exit MPH, launch angle).
* **Controls (1P, 2P Local & Gamepad):**
  * **1P Keyboard + Mouse:** Mouse or `WASD` aims pitch/bat reticle; `Space` / Left-Click pitches, swings, and meters throws; `1–4` / `Q,E` command baserunners.
  * **2P Local Shared Keyboard:** Player 1 (`WASD` + `Space` / `F` / `G`) vs. Player 2 (`Arrow Keys` + `Enter` / `Right Shift` / `/`), plus seamless dual XInput controller support via the Gamepad API with hot-plug listeners.

### 3.4 `src/events/` — Booth Announcer & Gritty Dugout Events
* **Hank Mercer Booth Commentary (`hank-mercer-booth.ts`):**
  * Subscribes to read-only post-play events (`strikeout_looking`, `bad_hop_single`, `booted_grounder`, `tin_wall_double`, `tired_arm_walk`, `home_run`) and triggers dry, gravelly minor-league radio callouts (processed through a warm AM/FM booth EQ filter + live caption ticker) alongside layered field audio (ash bat crack, leather mitt pop, dirt skid, small-crowd reactions).
* **Gritty Dugout & Clubhouse Dilemmas (`dugout-events.ts`):**
  * Replaces cartoon between-inning kart minigames with grounded independent-ball decisions triggered at key mid-game/post-game moments (e.g., pitching through forearm bark when an affiliated scout is behind the screen, shady clubhouse amphetamine/cortisone offers, booster cash-under-the-locker temptations, umpire/heckler confrontations).
  * Every event enforces **at least 3 distinct choices** with hidden probability checks weighted by `stamina`, `recklessness`, `wealth`, and `fame`, writing outcomes cleanly between half-innings so simulation determinism is never violated.

---

## 4. Resilience & Error Handling

1. **WebGL Context Loss:** Registers `webglcontextlost` and `webglcontextrestored` handlers on the canvas to pause `SimEngine` cleanly and rebuild GPU buffers without losing current inning/score state.
2. **Asset Fallback Guarantees:** If any `.glb` clip, PBR texture, or audio buffer fails to load, `AssetRegistry` substitutes a verified procedural mesh/material or Web Audio procedural synth sound and logs a structured warning rather than crashing the match.
3. **Controller Disconnects:** If a gamepad disconnects mid-pitch, play auto-pauses and surfaces an inline controller prompt allowing immediate keyboard takeover or reconnect.

---

## 5. Multi-Agent Team Execution & Verification Plan

### 5.1 Team Responsibilities
* **Gemini 4 Carbon (Game Director & Lead Graphics Architect):** Owns project architecture, `src/render/` 3D stadiums, PBR shaders, `1:7.5` athlete rig/equipment assembly, 2K photorealistic portrait generation, integration, and visual/performance QA.
* **Claude Opus 5.5 (Claude Code):** Owns `src/sim/` (`120 Hz` ballistics, swept bat contact, rough-clay bounce physics, regulation baseball rules, AI) and the `Vitest` deterministic test suite.
* **Claude Sonnet 5.5 (Claude Code):** Owns `src/ui/` broadcast HUD, mode menus (`Exhibition`, `2P`, `Practice`, `HR Derby`), `src/events/` Hank Mercer commentary & 3-choice gritty dugout events, and Web Audio soundscape synthesis.

### 5.2 Automated Verification Gates
1. **Deterministic Unit Suite (`vitest`):**
   * Verifies `4-Seam` upward Magnus carry vs. `12-6 Curve` downward drop; confirms zero bat-ball tunneling up to `102 mph`; validates exit-velocity cap (`<= 116 mph`), rough-clay deflection bounds, force/tag/infield-fly rules, SoA `RosterPool` fatigue decay, 3-choice dugout probability resolution, and `headToBodyRatio <= 0.155`.
2. **Playwright / Chrome DevTools Visual & FPS Grading:**
   * Launches the live game across all modes and captures reference screenshots (`BatterView`, `PitcherView`, `FieldingFollow`, `AthleteCloseup`, `AtBatPortraitCard`, `WashitaDay`, `IronworksTwilight`) on both `integrated` and `ultra` presets, asserting `0` console/shader errors, normal human player proportions, crisp broadcast UI legibility, and smooth frame timing.
