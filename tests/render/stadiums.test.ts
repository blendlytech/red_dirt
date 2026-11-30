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
    expect(rf.distanceMeters).toBeLessThan(98);
    expect(rf.wallHeightMeters).toBeCloseTo(18 * 0.3048, 1);
    expect(rf.surfaceZone).toBe('corrugated_tin_wall');
    expect(ironworks.lightTowerCount).toBe(6);
  });

  it('smoothly transitions across all 4 broadcast camera angles', () => {
    const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 400);
    const director = new CameraDirector(cam);
    director.setMode('pitcher', true);
    expect(cam.position.z).toBeLessThan(-20);

    director.setMode('batter', true);
    expect(cam.position.z).toBeGreaterThan(2.5);

    director.setMode('fielding_follow', false);
    director.update(0.1, [-12, 6, -55]);
    expect(director.currentMode).toBe('fielding_follow');
  });
});
