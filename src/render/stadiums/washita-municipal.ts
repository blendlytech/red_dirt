import * as THREE from 'three';
import { BASE_POSITIONS, DIAMOND_METERS, FEET_TO_METERS } from '../../sim/coordinates';
import type { QualityPresetConfig } from '../quality-manager';
import { disposeObject3DResources, type PbrSurfaceSet } from '../textures/pbr-surfaces';
import type { BuiltStadium3D, OutfieldWallSample } from './stadium-types';

export function buildCommonDiamondGeometry(
  group: THREE.Group,
  pbr: PbrSurfaceSet,
  quality: QualityPresetConfig,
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
  const turf = new THREE.Mesh(new THREE.CircleGeometry(158, 64), grassMat);
  turf.rotation.x = -Math.PI / 2;
  turf.position.set(0, -0.012, -48);
  turf.receiveShadow = true;
  group.add(turf);

  // Warning-track crushed red-shale outer apron
  const warningTrack = new THREE.Mesh(new THREE.RingGeometry(91, 132, 56), clayMat);
  warningTrack.rotation.x = -Math.PI / 2;
  warningTrack.position.set(0, -0.004, 0);
  warningTrack.receiveShadow = true;
  group.add(warningTrack);

  // Skinned Oklahoma red-clay infield arc (29m radius around mound) + home-plate dirt circle
  const infieldSkin = new THREE.Mesh(new THREE.CircleGeometry(29.0, 48), clayMat);
  infieldSkin.rotation.x = -Math.PI / 2;
  infieldSkin.position.set(0, 0.004, DIAMOND_METERS.moundRubberZ);
  infieldSkin.receiveShadow = true;
  group.add(infieldSkin);

  const homeCircle = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), clayMat);
  homeCircle.rotation.x = -Math.PI / 2;
  homeCircle.position.set(0, 0.006, -0.35);
  homeCircle.receiveShadow = true;
  group.add(homeCircle);

  // Basepath dirt lanes connecting Home -> 1B and Home -> 3B
  for (const sign of [1, -1] as const) {
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 27.5), clayMat);
    lane.rotation.x = -Math.PI / 2;
    lane.rotation.z = sign * (-Math.PI / 4);
    lane.position.set(sign * 9.7, 0.005, -9.7);
    lane.receiveShadow = true;
    group.add(lane);
  }

  // Inner grass diamond cutout
  const innerGrass = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 24.0), grassMat);
  innerGrass.rotation.x = -Math.PI / 2;
  innerGrass.rotation.z = Math.PI / 4;
  innerGrass.position.set(0, 0.008, -19.397);
  innerGrass.receiveShadow = true;
  group.add(innerGrass);

  // Raised 10-inch pitcher's mound + white rubber slab
  const mound = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.74, DIAMOND_METERS.moundHeightY, 28),
    clayMat,
  );
  mound.position.set(0, DIAMOND_METERS.moundHeightY * 0.5, DIAMOND_METERS.moundRubberZ);
  mound.receiveShadow = true;
  group.add(mound);

  const chalkMat = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.9 });
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.03, 0.15), chalkMat);
  rubber.position.set(0, DIAMOND_METERS.moundHeightY + 0.01, DIAMOND_METERS.moundRubberZ);
  group.add(rubber);

  // Bases (1B, 2B, 3B) + Home Plate + Chalk Batter's Boxes & Foul Lines
  for (const key of ['first', 'second', 'third'] as const) {
    const pos = BASE_POSITIONS[key];
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.38), chalkMat);
    bag.rotation.y = Math.PI / 4;
    bag.position.set(pos[0], 0.038, pos[2]);
    bag.castShadow = quality.realtimeShadows;
    group.add(bag);
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 5), chalkMat);
  plate.position.set(0, 0.014, -0.15);
  group.add(plate);

  for (const boxX of [-0.68, 0.68] as const) {
    const boxOutline = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.57, 4), chalkMat);
    boxOutline.rotation.x = -Math.PI / 2;
    boxOutline.rotation.z = Math.PI / 4;
    boxOutline.position.set(boxX, 0.013, -0.18);
    group.add(boxOutline);
  }

  for (const sign of [1, -1] as const) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 108), chalkMat);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = sign * (-Math.PI / 4);
    line.position.set(sign * 38.1, 0.012, -38.1);
    group.add(line);
  }

  // First-base and third-base dugouts + protective rails
  const dugoutMat = new THREE.MeshStandardMaterial({ color: '#46423d', roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#24362b', roughness: 0.65 });
  for (const sign of [1, -1] as const) {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.5, 13.5), dugoutMat);
    shell.position.set(sign * 18.2, 1.25, -7.8);
    shell.rotation.y = sign * (Math.PI / 4);
    shell.castShadow = quality.realtimeShadows;
    group.add(shell);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 13.6), railMat);
    rail.position.set(sign * 16.9, 0.52, -9.1);
    rail.rotation.y = sign * (Math.PI / 4);
    group.add(rail);
  }

  // Galvanized chain-link backstop behind home plate
  const backstopMat = new THREE.MeshStandardMaterial({
    color: '#7a8288',
    metalness: 0.65,
    roughness: 0.45,
    wireframe: true,
  });
  const backstop = new THREE.Mesh(
    new THREE.CylinderGeometry(13.5, 13.5, 7.2, 18, 4, true, Math.PI - 0.85, 1.7),
    backstopMat,
  );
  backstop.position.set(0, 3.6, -4.2);
  group.add(backstop);

  // Single-draw-call InstancedMesh spectators seated atop tiered grandstand risers
  const crowdGeo = new THREE.BoxGeometry(0.42, 0.72, 0.34);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.88 });
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, quality.crowdCount);
  const dummy = new THREE.Object3D();
  const palette = [0x8c2318, 0xd9a441, 0x3b4d63, 0xd8d2c5, 0x4f5d48, 0x6b3e2e];
  const color = new THREE.Color();

  for (let i = 0; i < quality.crowdCount; i++) {
    const row = i % 8;
    const col = Math.floor(i / 8);
    const spreadX = ((col * 37) % 40) - 20 + (row % 2) * 0.3;
    const riserTopY = 0.8 + row * 0.72;
    const seatY = riserTopY + 0.36;
    const seatZ = 14.2 + row * 1.05;
    dummy.position.set(spreadX, seatY, seatZ);
    dummy.lookAt(0, 0.8, -12);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(palette[(i * 7 + row) % palette.length] ?? 0x8c2318);
    crowdMesh.setColorAt(i, color);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  group.add(crowdMesh);
}

export function buildSteppedGrandstand(
  group: THREE.Group,
  tierMaterial: THREE.Material,
  widthMeters: number,
): void {
  const stepGeo = new THREE.BoxGeometry(widthMeters, 0.72, 1.05);
  for (let row = 0; row < 8; row++) {
    const riserTopY = 0.8 + row * 0.72;
    const step = new THREE.Mesh(stepGeo, tierMaterial);
    step.position.set(0, riserTopY - 0.36, 14.2 + row * 1.05);
    step.receiveShadow = true;
    group.add(step);
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(widthMeters, 7.6, 0.8), tierMaterial);
  backWall.position.set(0, 3.8, 23.1);
  group.add(backWall);
}

export function addOutfieldFoulPoles(
  group: THREE.Group,
  getWallAtSprayRad: (rad: number) => OutfieldWallSample,
): void {
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#e5b53b',
    metalness: 0.45,
    roughness: 0.42,
  });
  for (const sign of [-1, 1] as const) {
    const rad = sign * (Math.PI / 4);
    const w = getWallAtSprayRad(rad);
    const px = Math.sin(rad) * w.distanceMeters;
    const pz = -Math.cos(rad) * w.distanceMeters;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 11.5, 8), poleMat);
    pole.position.set(px, 5.75, pz);
    group.add(pole);
  }
}

export function buildWashitaMunicipal(
  pbr: PbrSurfaceSet,
  quality: QualityPresetConfig,
): BuiltStadium3D {
  const group = new THREE.Group();
  group.name = 'WashitaCountyMunicipalField';
  buildCommonDiamondGeometry(group, pbr, quality);

  // Afternoon 4:00 PM hard Oklahoma sun + warm red-clay ground bounce hemisphere
  const hemi = new THREE.HemisphereLight(0xdcebf7, 0x9b5336, 0.75);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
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
    const clamped = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, sprayRad));
    const norm = clamped / (Math.PI / 4); // -1 (LF 330ft) .. 0 (CF 402ft) .. +1 (RF 325ft)
    const edgeFeet = norm < 0 ? 330 : 325;
    const centerBulge = (1 - norm * norm) * (402 - edgeFeet);
    return {
      distanceMeters: (edgeFeet + centerBulge) * FEET_TO_METERS,
      wallHeightMeters: 10 * FEET_TO_METERS, // 3.048 m weathered green timber wall
      surfaceZone: 'timber_wall',
    };
  };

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

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(segLen + 0.15, w0.wallHeightMeters, 0.28),
      timberMat,
    );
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

  addOutfieldFoulPoles(group, getWallAtSprayRad);

  // Stepped concrete municipal grandstand + overhang roof + manual tin scoreboard
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#8d887f', roughness: 0.92 });
  buildSteppedGrandstand(group, concreteMat, 44);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.45, 13),
    new THREE.MeshStandardMaterial({ color: '#394b3e', metalness: 0.4, roughness: 0.6 }),
  );
  roof.position.set(0, 9.8, 18.5);
  group.add(roof);

  const scoreboard = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 5.6, 0.45),
    new THREE.MeshStandardMaterial({ color: '#1f3627', roughness: 0.8 }),
  );
  scoreboard.position.set(-34, 5.8, -112);
  scoreboard.lookAt(0, 4, 0);
  group.add(scoreboard);

  return {
    id: 'washita_municipal',
    displayName: 'Washita County Municipal Field',
    clayRoughness: 0.65,
    skyColorHex: 0x9ec3e6,
    fogColorHex: 0xcbdbe8,
    fogDensity: 0.0015,
    lightTowerCount: 0,
    group,
    getWallAtSprayRad,
    dispose() {
      disposeObject3DResources(group);
    },
  };
}
