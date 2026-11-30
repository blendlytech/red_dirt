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

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(DIAMOND_METERS.ballRadius * 1.25, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#fbf9f3', roughness: 0.55 }),
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.position.set(0, 1.85, DIAMOND_METERS.pitchReleaseZ);
    this.scene.add(this.ballMesh);

    this.runnerRigs = {
      first: this.spawnRig(awayClub, awayClub.battingOrderIndices[0] ?? 0, 'runner'),
      second: this.spawnRig(awayClub, awayClub.battingOrderIndices[1] ?? 0, 'runner'),
      third: this.spawnRig(awayClub, awayClub.battingOrderIndices[2] ?? 0, 'runner'),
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

    const batterIdx = batClub.battingOrderIndices[0] ?? 0;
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
    this.ballMesh.position.set(
      ballPos[0],
      Math.max(DIAMOND_METERS.ballRadius, ballPos[1]),
      ballPos[2],
    );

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
