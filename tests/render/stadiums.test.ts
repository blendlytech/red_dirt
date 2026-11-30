import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createDefaultClubs } from '../../src/sim/clubs-data';
import { MatchRulesEngine } from '../../src/sim/rules-engine';
import { CameraDirector } from '../../src/render/camera-director';
import { FieldScene3D, WebGlRendererLike } from '../../src/render/field-scene';
import { QUALITY_PRESETS } from '../../src/render/quality-manager';
import { buildIronworksFairgrounds } from '../../src/render/stadiums/ironworks-fairgrounds';
import { buildWashitaMunicipal } from '../../src/render/stadiums/washita-municipal';
import { createPbrSurfaceSet, disposePbrSurfaceSet } from '../../src/render/textures/pbr-surfaces';

describe('Regional 3D PBR Ballparks, CameraDirector & FieldScene3D', () => {
  it('constructs Washita County Municipal Field with un-occluded stepped grandstand seating', () => {
    const pbr = createPbrSurfaceSet(64);
    const washita = buildWashitaMunicipal(pbr, QUALITY_PRESETS.integrated);
    expect(washita.clayRoughness).toBeCloseTo(0.65, 2);

    const lf = washita.getWallAtSprayRad((-45 * Math.PI) / 180);
    const cf = washita.getWallAtSprayRad(0);
    const rf = washita.getWallAtSprayRad((45 * Math.PI) / 180);
    expect(lf.distanceMeters).toBeCloseTo(330 * 0.3048, 1);
    expect(cf.distanceMeters).toBeCloseTo(402 * 0.3048, 1);
    expect(rf.distanceMeters).toBeCloseTo(325 * 0.3048, 1);

    // Verify InstancedMesh spectators sit ABOVE grandstand step risers
    let instancedCrowd: THREE.InstancedMesh | null = null;
    washita.group.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        instancedCrowd = obj as THREE.InstancedMesh;
      }
    });
    expect(instancedCrowd).not.toBeNull();
    const m = new THREE.Matrix4();
    instancedCrowd!.getMatrixAt(0, m);
    const seatPos = new THREE.Vector3().setFromMatrixPosition(m);
    expect(seatPos.y).toBeGreaterThan(0.8); // Riser 0 top is at y=0.8

    washita.dispose();
    disposePbrSurfaceSet(pbr);
  });

  it('constructs Ironworks Fairgrounds Park with 312ft short RF porch, 18ft tin screen, and 6 floodlight towers', () => {
    const pbr = createPbrSurfaceSet(64);
    const ironworks = buildIronworksFairgrounds(pbr, QUALITY_PRESETS.ultra);
    const rf = ironworks.getWallAtSprayRad((42 * Math.PI) / 180);
    expect(rf.distanceMeters).toBeLessThan(98);
    expect(rf.wallHeightMeters).toBeCloseTo(18 * 0.3048, 1);
    expect(rf.surfaceZone).toBe('corrugated_tin_wall');
    expect(ironworks.lightTowerCount).toBe(6);

    ironworks.dispose();
    disposePbrSurfaceSet(pbr);
  });

  it('smoothly moves CameraDirector across all 4 broadcast angles and applies contact impulse', () => {
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 400);
    const director = new CameraDirector(cam);
    director.setMode('pitcher', true);
    expect(cam.position.z).toBeLessThan(-20);

    director.setMode('broadcast_high', true);
    expect(cam.position.y).toBeGreaterThan(10);

    director.setMode('batter', true);
    const baseBatterY = cam.position.y;
    director.triggerContactImpulse();
    director.update(0.016);
    expect(cam.position.y).not.toBe(baseBatterY);

    director.setMode('fielding_follow', false);
    director.update(0.25, [-18, 9, -62]);
    expect(cam.position.x).toBeLessThan(0);
    expect(cam.fov).toBe(45);
  });

  it('synchronizes FieldScene3D batter changes, half-inning swaps, preset switches, and clean disposal', () => {
    const fakeCanvas = new EventTarget() as HTMLCanvasElement;
    let renderCalls = 0;
    let disposed = false;
    const mockRenderer: WebGlRendererLike = {
      getContext: () => null,
      setPixelRatio: () => {},
      setSize: () => {},
      render: () => {
        renderCalls++;
      },
      dispose: () => {
        disposed = true;
      },
      shadowMap: { enabled: false, type: THREE.PCFSoftShadowMap },
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.0,
    };

    const { pool, clubs } = createDefaultClubs();
    const engine = new MatchRulesEngine({
      mode: 'exhibition_1p',
      stadiumId: 'washita_municipal',
      awayClub: clubs[1],
      homeClub: clubs[0],
      pool,
    });

    const fieldScene = new FieldScene3D(
      fakeCanvas,
      pool,
      clubs[1],
      clubs[0],
      'washita_municipal',
      mockRenderer,
    );
    expect(fieldScene.currentPreset).toBe('integrated');

    fieldScene.syncSnapshot(engine.getSnapshot(), [0, 1.5, -10], 0.016);
    expect(renderCalls).toBe(1);

    // Advance batter via walk and verify batterRig updates cleanly without crash
    for (let i = 0; i < 4; i++) engine.recordCalledPitch(false);
    fieldScene.syncSnapshot(engine.getSnapshot(), [0, 1.5, -16], 0.016);
    expect(renderCalls).toBe(2);

    fieldScene.setQualityPreset('ultra');
    expect(fieldScene.currentPreset).toBe('ultra');
    fieldScene.loadStadium('ironworks_fairgrounds');
    expect(fieldScene.stadium.id).toBe('ironworks_fairgrounds');

    fieldScene.dispose();
    expect(disposed).toBe(true);
  });
});
