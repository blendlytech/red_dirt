import * as THREE from 'three';
import { FEET_TO_METERS } from '../../sim/coordinates';
import type { QualityPresetConfig } from '../quality-manager';
import { disposeObject3DResources, type PbrSurfaceSet } from '../textures/pbr-surfaces';
import type { BuiltStadium3D, OutfieldWallSample } from './stadium-types';
import {
  addOutfieldFoulPoles,
  buildCommonDiamondGeometry,
  buildSteppedGrandstand,
} from './washita-municipal';

export function buildIronworksFairgrounds(
  pbr: PbrSurfaceSet,
  quality: QualityPresetConfig,
): BuiltStadium3D {
  const group = new THREE.Group();
  group.name = 'IronworksFairgroundsPark';
  buildCommonDiamondGeometry(group, pbr, quality);

  // 8:15 PM Twilight sky + 6 steel halogen light towers
  const hemi = new THREE.HemisphereLight(0x3a4d7a, 0x3b241b, 0.58);
  group.add(hemi);

  const keyFlood = new THREE.DirectionalLight(0xfff5e4, 2.1);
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

  const rimFlood = new THREE.DirectionalLight(0xdce8ff, 1.0);
  rimFlood.position.set(-52, 42, -98);
  group.add(rimFlood);

  const getWallAtSprayRad = (sprayRad: number): OutfieldWallSample => {
    const clamped = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, sprayRad));
    const norm = clamped / (Math.PI / 4); // -1 (LF 340ft) .. +1 (RF 312ft short tin porch)
    const edgeFeet = norm < 0 ? 340 : 312;
    const bulgeShape = norm > 0 ? Math.pow(1 - norm, 1.8) : 1 - norm * norm;
    const centerBulge = bulgeShape * (408 - edgeFeet);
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
    const p0 = new THREE.Vector3(
      Math.sin(a0) * w0.distanceMeters,
      0,
      -Math.cos(a0) * w0.distanceMeters,
    );
    const p1 = new THREE.Vector3(
      Math.sin(a1) * w1.distanceMeters,
      0,
      -Math.cos(a1) * w1.distanceMeters,
    );
    const segLen = p0.distanceTo(p1);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);

    const mat = w0.surfaceZone === 'corrugated_tin_wall' ? tinMat : brickMat;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(segLen + 0.16, w0.wallHeightMeters, 0.32),
      mat,
    );
    panel.position.set(mid.x, w0.wallHeightMeters * 0.5, mid.z);
    panel.lookAt(0, w0.wallHeightMeters * 0.5, 0);
    panel.castShadow = quality.realtimeShadows;
    panel.receiveShadow = true;
    group.add(panel);
  }

  addOutfieldFoulPoles(group, getWallAtSprayRad);

  // Foul-territory bullpen mounds down LF/RF lines
  const bullpenClay = new THREE.MeshStandardMaterial({
    map: pbr.redClay.map,
    roughness: 0.9,
  });
  for (const sign of [-1, 1] as const) {
    const bpMound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.9, 0.18, 18), bullpenClay);
    bpMound.position.set(sign * 49, 0.09, -39);
    group.add(bpMound);
  }

  // 6 Steel Halogen Floodlight Towers + glowing lamp banks
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#394048',
    metalness: 0.72,
    roughness: 0.42,
  });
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

    const headBank = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.3, 0.5), bankMat);
    headBank.position.set(tx, 32.4, tz);
    headBank.lookAt(0, 0, -28);
    group.add(headBank);
  }

  // Stepped brick industrial grandstand behind home plate
  buildSteppedGrandstand(group, brickMat, 46);

  return {
    id: 'ironworks_fairgrounds',
    displayName: 'Ironworks Fairgrounds Park',
    clayRoughness: 0.5,
    skyColorHex: 0x1a243b,
    fogColorHex: 0x222c44,
    fogDensity: 0.0022,
    lightTowerCount: towerCoords.length,
    group,
    getWallAtSprayRad,
    dispose() {
      disposeObject3DResources(group);
    },
  };
}
