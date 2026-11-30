import * as THREE from 'three';
import { BASE_POSITIONS, DIAMOND_METERS, Vec3 } from '../sim/coordinates';
import type { ClubDefinition } from '../sim/clubs-data';
import { DEFAULT_FIELDER_SPOTS } from '../sim/dirt-fielding';
import type { FieldPosition, RosterPool } from '../sim/roster-pool';
import type { MatchSimSnapshot, StadiumId } from '../sim/rules-engine';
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
import type { BuiltStadium3D } from './stadiums/stadium-types';
import { buildWashitaMunicipal } from './stadiums/washita-municipal';
import {
  PbrSurfaceSet,
  createPbrSurfaceSet,
  disposeObject3DResources,
  disposePbrSurfaceSet,
} from './textures/pbr-surfaces';

export interface WebGlRendererLike {
  getContext(): WebGLRenderingContext | WebGL2RenderingContext | null;
  setPixelRatio(value: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  shadowMap: { enabled: boolean; type: THREE.ShadowMapType };
  toneMapping: THREE.ToneMapping;
  toneMappingExposure: number;
}

interface FielderEntry {
  pos: FieldPosition;
  rig: AthleteRigInstance;
}

export class FieldScene3D {
  readonly renderer: WebGlRendererLike;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly cameraDirector: CameraDirector;

  private preset: QualityPresetConfig;
  private pbr: PbrSurfaceSet;
  private activeStadium: BuiltStadium3D | null = null;
  private readonly ballMesh: THREE.Mesh;
  private readonly fielderRigs = new Map<FieldPosition, AthleteRigInstance>();
  private readonly fielderEntries: FielderEntry[] = [];
  private batterRig: AthleteRigInstance | null = null;
  private activeBatterIndex = -1;
  private activeIsTopInning = true;
  private runnerRigs: Record<'first' | 'second' | 'third', AthleteRigInstance> | null = null;
  private readonly detachContextRecovery: () => void;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pool: RosterPool,
    private awayClub: ClubDefinition,
    private homeClub: ClubDefinition,
    initialStadiumId: StadiumId = 'washita_municipal',
    rendererOverride?: WebGlRendererLike,
  ) {
    this.renderer =
      rendererOverride ??
      new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
    const gpuStr = detectRendererString(this.renderer.getContext());
    this.preset = QUALITY_PRESETS[chooseInitialQualityPreset(gpuStr)];
    this.applyRendererSettings();

    const w = typeof window !== 'undefined' ? Math.max(1, window.innerWidth) : 1280;
    const h = typeof window !== 'undefined' ? Math.max(1, window.innerHeight) : 720;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 380);
    this.cameraDirector = new CameraDirector(this.camera);

    this.pbr = createPbrSurfaceSet(this.preset.textureSize);

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(DIAMOND_METERS.ballRadius * 1.25, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#fbf9f3', roughness: 0.55 }),
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.position.set(0, 1.85, DIAMOND_METERS.pitchReleaseZ);
    this.scene.add(this.ballMesh);

    this.loadStadium(initialStadiumId);
    this.rebuildActiveAthletes(true, awayClub.battingOrderIndices[0] ?? 0);

    this.detachContextRecovery = attachWebGlContextRecovery(
      canvas,
      () => {},
      () => {
        disposePbrSurfaceSet(this.pbr);
        this.pbr = createPbrSurfaceSet(this.preset.textureSize);
        if (this.activeStadium) {
          this.loadStadium(this.activeStadium.id);
        }
      },
    );
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
    }
  }

  get currentPreset(): QualityPresetName {
    return this.preset.name;
  }

  get stadium(): BuiltStadium3D {
    if (!this.activeStadium) throw new Error('No stadium loaded');
    return this.activeStadium;
  }

  setQualityPreset(name: QualityPresetName): void {
    const prevId = this.activeStadium?.id ?? 'washita_municipal';
    this.preset = QUALITY_PRESETS[name];
    this.applyRendererSettings();
    disposePbrSurfaceSet(this.pbr);
    this.pbr = createPbrSurfaceSet(this.preset.textureSize);
    this.loadStadium(prevId);
  }

  loadStadium(id: StadiumId): void {
    if (this.activeStadium) {
      this.scene.remove(this.activeStadium.group);
      this.activeStadium.dispose();
    }
    this.activeStadium =
      id === 'ironworks_fairgrounds'
        ? buildIronworksFairgrounds(this.pbr, this.preset)
        : buildWashitaMunicipal(this.pbr, this.preset);
    this.scene.background = new THREE.Color(this.activeStadium.skyColorHex);
    this.scene.fog = new THREE.FogExp2(
      this.activeStadium.fogColorHex,
      this.activeStadium.fogDensity,
    );
    this.scene.add(this.activeStadium.group);
  }

  setClubs(awayClub: ClubDefinition, homeClub: ClubDefinition, isTopInning: boolean): void {
    this.awayClub = awayClub;
    this.homeClub = homeClub;
    const batClub = isTopInning ? awayClub : homeClub;
    this.rebuildActiveAthletes(isTopInning, batClub.battingOrderIndices[0] ?? 0);
  }

  rebuildActiveAthletes(isTopInning: boolean, batterIndex?: number): void {
    this.disposeFieldersAndRunners();
    this.activeIsTopInning = isTopInning;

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
      this.fielderEntries.push({ pos, rig });
      this.scene.add(rig.root);
    });

    this.runnerRigs = {
      first: this.spawnRig(batClub, batClub.battingOrderIndices[0] ?? 0, 'runner'),
      second: this.spawnRig(batClub, batClub.battingOrderIndices[1] ?? 0, 'runner'),
      third: this.spawnRig(batClub, batClub.battingOrderIndices[2] ?? 0, 'runner'),
    };
    for (const key of ['first', 'second', 'third'] as const) {
      const rRig = this.runnerRigs[key];
      const bp = BASE_POSITIONS[key];
      rRig.root.position.set(bp[0], 0, bp[2]);
      rRig.root.lookAt(0, 0, key === 'first' ? -38.8 : 0);
      rRig.root.visible = false;
      this.scene.add(rRig.root);
    }

    const resolvedBatter = batterIndex ?? batClub.battingOrderIndices[0] ?? 0;
    this.rebuildBatterRig(batClub, resolvedBatter);
  }

  triggerPitchAnimation(): void {
    this.fielderRigs.get('P')?.setAnimation('pitch_delivery', 0.08);
  }

  triggerSwingAnimation(): void {
    this.batterRig?.setAnimation('bat_swing', 0.05);
  }

  resetPlayPoses(): void {
    for (const entry of this.fielderEntries) {
      entry.rig.setAnimation(entry.pos === 'P' ? 'pitch_windup' : 'idle_ready', 0.15);
    }
    this.batterRig?.setAnimation('bat_stance', 0.15);
  }

  syncSnapshot(snap: MatchSimSnapshot, ballPos: Vec3, dt: number): void {
    if (snap.isTopInning !== this.activeIsTopInning) {
      this.rebuildActiveAthletes(snap.isTopInning, snap.currentBatterIndex);
    } else if (snap.currentBatterIndex !== this.activeBatterIndex) {
      const batClub = snap.isTopInning ? this.awayClub : this.homeClub;
      this.rebuildBatterRig(batClub, snap.currentBatterIndex);
    }

    this.ballMesh.position.set(
      ballPos[0],
      Math.max(DIAMOND_METERS.ballRadius, ballPos[1]),
      ballPos[2],
    );

    if (this.runnerRigs) {
      this.runnerRigs.first.root.visible = snap.bases.first !== null;
      this.runnerRigs.second.root.visible = snap.bases.second !== null;
      this.runnerRigs.third.root.visible = snap.bases.third !== null;
      if (this.runnerRigs.first.root.visible) this.runnerRigs.first.update(dt);
      if (this.runnerRigs.second.root.visible) this.runnerRigs.second.update(dt);
      if (this.runnerRigs.third.root.visible) this.runnerRigs.third.update(dt);
    }

    const defClub = snap.isTopInning ? this.homeClub : this.awayClub;
    for (const entry of this.fielderEntries) {
      const idx = defClub.fieldAlignment[entry.pos];
      const targetDirt = this.pool.dirtWear[idx] ?? 0;
      if (targetDirt > entry.rig.uniformState.redClayStain) {
        applyUniformDirtWear(entry.rig, targetDirt - entry.rig.uniformState.redClayStain);
      }
      entry.rig.update(dt);
    }
    this.batterRig?.update(dt);
    this.cameraDirector.update(dt, ballPos);
    this.renderer.render(this.scene, this.camera);
  }

  setCameraMode(mode: CameraMode, snapImmediate = false): void {
    this.cameraDirector.setMode(mode, snapImmediate);
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
    }
    this.detachContextRecovery();
    this.disposeFieldersAndRunners();
    if (this.batterRig) {
      this.scene.remove(this.batterRig.root);
      this.batterRig.dispose();
      this.batterRig = null;
    }
    if (this.activeStadium) {
      this.scene.remove(this.activeStadium.group);
      this.activeStadium.dispose();
      this.activeStadium = null;
    }
    this.scene.remove(this.ballMesh);
    disposeObject3DResources(this.ballMesh);
    disposePbrSurfaceSet(this.pbr);
    this.renderer.dispose();
  }

  private rebuildBatterRig(batClub: ClubDefinition, batterIdx: number): void {
    if (this.batterRig) {
      this.scene.remove(this.batterRig.root);
      this.batterRig.dispose();
    }
    this.activeBatterIndex = batterIdx;
    const batterMeta = this.pool.getMeta(batterIdx);
    this.batterRig = this.spawnRig(batClub, batterIdx, 'batter');
    const boxX = batterMeta.bats === 'L' ? 0.68 : -0.68;
    this.batterRig.root.position.set(boxX, 0, -0.18);
    this.batterRig.root.rotation.y = batterMeta.bats === 'L' ? -Math.PI / 2 : Math.PI / 2;
    this.batterRig.setAnimation('bat_stance', 0.05);
    this.scene.add(this.batterRig.root);
  }

  private disposeFieldersAndRunners(): void {
    for (const entry of this.fielderEntries) {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
    }
    this.fielderRigs.clear();
    this.fielderEntries.length = 0;

    if (this.runnerRigs) {
      for (const key of ['first', 'second', 'third'] as const) {
        this.scene.remove(this.runnerRigs[key].root);
        this.runnerRigs[key].dispose();
      }
      this.runnerRigs = null;
    }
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
    const devRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = typeof window !== 'undefined' ? Math.max(1, window.innerWidth) : 1280;
    const h = typeof window !== 'undefined' ? Math.max(1, window.innerHeight) : 720;
    const pr = Math.min(devRatio, this.preset.pixelRatioCap);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = this.preset.realtimeShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
  }

  private readonly handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };
}
