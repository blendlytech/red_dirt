import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

import { disposeObject3DResources } from './textures/pbr-surfaces';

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
  dispose(): void;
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

const scratchTop = new THREE.Vector3();
const scratchNeck = new THREE.Vector3();
const scratchFoot = new THREE.Vector3();

export function verifyRealisticProportions(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const headTop = root.getObjectByName('mixamorigHeadTop_End');
  const neck = root.getObjectByName('mixamorigNeck');
  const leftFoot = root.getObjectByName('mixamorigLeftFoot');
  if (!headTop || !neck) {
    throw new Error('Missing mixamorigHeadTop_End or mixamorigNeck bones on athlete rig');
  }
  headTop.getWorldPosition(scratchTop);
  neck.getWorldPosition(scratchNeck);
  if (leftFoot) {
    leftFoot.getWorldPosition(scratchFoot);
  } else {
    root.getWorldPosition(scratchFoot);
  }

  const headMeters = scratchTop.distanceTo(scratchNeck);
  const totalHeight = Math.max(0.5, scratchTop.y - (scratchFoot.y - 0.06));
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
  zoneTag: number, // 0 = jersey, 1 = pants, 2 = trim/socks, 3 = skin, 4 = cleats/hair
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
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
    stainZone[i] = zoneTag === 1 || zoneTag === 0 ? 1.0 : 0.12;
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

  // Canonical 1.84m frame scaled by s = heightMeters / 1.84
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
      hips,
      spine,
      spine1,
      neck,
      head,
      headEnd,
      lShoulder,
      lArm,
      lForeArm,
      lHand,
      rShoulder,
      rArm,
      rForeArm,
      rHand,
      lUpLeg,
      lLeg,
      lFoot,
      rUpLeg,
      rLeg,
      rFoot,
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
  const pelvis = new THREE.CylinderGeometry(0.155 * s, 0.148 * s, 0.19 * s, 14);
  pelvis.scale(1.08, 1, 0.76);
  pelvis.translate(0, 0.98 * s, 0);
  parts.push(tagPartGeometry(pelvis, BONE_INDICES.hips, BONE_INDICES.spine, pantsRgb, 1));

  // Leather belt + front buckle
  const belt = new THREE.CylinderGeometry(0.16 * s, 0.16 * s, 0.036 * s, 14);
  belt.scale(1.09, 1, 0.77);
  belt.translate(0, 1.06 * s, 0);
  parts.push(tagPartGeometry(belt, BONE_INDICES.hips, BONE_INDICES.hips, [0.11, 0.08, 0.06], 4));

  // Athletic buttoned baseball jersey torso + center placket trim
  const chest = new THREE.CylinderGeometry(0.208 * s, 0.158 * s, 0.50 * s, 16);
  chest.scale(1.08, 1, 0.72);
  chest.translate(0, 1.32 * s, 0);
  parts.push(tagPartGeometry(chest, BONE_INDICES.spine, BONE_INDICES.spine1, jerseyRgb, 0));

  const placket = new THREE.BoxGeometry(0.022 * s, 0.46 * s, 0.015 * s);
  placket.translate(0, 1.33 * s, 0.148 * s);
  parts.push(tagPartGeometry(placket, BONE_INDICES.spine, BONE_INDICES.spine1, trimRgb, 2));

  // Rounded deltoid shoulder caps for smooth humanoid silhouette
  for (const side of [1, -1] as const) {
    const deltoid = new THREE.SphereGeometry(0.074 * s, 10, 8);
    deltoid.translate(side * 0.21 * s, 1.54 * s, 0);
    const shIdx = side === 1 ? BONE_INDICES.leftShoulder : BONE_INDICES.rightShoulder;
    parts.push(tagPartGeometry(deltoid, shIdx, shIdx, jerseyRgb, 0));
  }

  // Muscular neck + realistically proportioned oval head + nose/hair detail
  const neckGeo = new THREE.CylinderGeometry(0.056 * s, 0.066 * s, 0.105 * s, 12);
  neckGeo.translate(0, 1.615 * s, 0);
  parts.push(tagPartGeometry(neckGeo, BONE_INDICES.neck, BONE_INDICES.head, skinRgb, 3));

  const headGeo = new THREE.SphereGeometry(0.095 * s, 16, 14);
  headGeo.scale(0.88, 1.08, 0.95); // Realistic human cranium/jaw — NEVER bobblehead
  headGeo.translate(0, 1.732 * s, 0.008 * s);
  parts.push(tagPartGeometry(headGeo, BONE_INDICES.head, BONE_INDICES.head, skinRgb, 3));

  const noseGeo = new THREE.ConeGeometry(0.016 * s, 0.036 * s, 6);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.translate(0, 1.725 * s, 0.098 * s);
  parts.push(tagPartGeometry(noseGeo, BONE_INDICES.head, BONE_INDICES.head, skinRgb, 3));

  const hairNape = new THREE.CylinderGeometry(0.082 * s, 0.076 * s, 0.055 * s, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9);
  hairNape.translate(0, 1.705 * s, -0.005 * s);
  parts.push(tagPartGeometry(hairNape, BONE_INDICES.head, BONE_INDICES.head, [0.14, 0.10, 0.07], 4));

  // Arms: short-sleeve jersey + undershirt cuff + exposed forearm + hands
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

  // Legs: tailored baseball pants to below knee + knee cap + team stirrup socks + cleats
  for (const side of [1, -1] as const) {
    const upIdx = side === 1 ? BONE_INDICES.leftUpLeg : BONE_INDICES.rightUpLeg;
    const loIdx = side === 1 ? BONE_INDICES.leftLeg : BONE_INDICES.rightLeg;
    const ftIdx = side === 1 ? BONE_INDICES.leftFoot : BONE_INDICES.rightFoot;
    const x = side * 0.105 * s;

    const thigh = new THREE.CylinderGeometry(0.086 * s, 0.068 * s, 0.45 * s, 12);
    thigh.translate(x, 0.71 * s, 0);
    parts.push(tagPartGeometry(thigh, upIdx, loIdx, pantsRgb, 1));

    const calfSock = new THREE.CylinderGeometry(0.062 * s, 0.044 * s, 0.40 * s, 10);
    calfSock.translate(x, 0.29 * s, 0);
    parts.push(tagPartGeometry(calfSock, loIdx, ftIdx, trimRgb, 2));

    const cleat = new THREE.BoxGeometry(0.088 * s, 0.065 * s, 0.22 * s);
    cleat.translate(x, 0.035 * s, 0.045 * s);
    parts.push(tagPartGeometry(cleat, ftIdx, ftIdx, [0.08, 0.08, 0.09], 4));
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) {
    part.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge uniformed athlete geometry');
  }
  return merged;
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

// Minimal 3x5 bitmap font for readable 3D jersey back numbers without DOM canvas dependencies
const DIGIT_GLYPHS: Readonly<Record<string, readonly number[]>> = {
  '0': [1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1],
  '1': [0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1],
  '2': [1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1],
  '3': [1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1],
  '4': [1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0, 0, 1],
  '5': [1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1],
  '6': [1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  '8': [1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1],
};

function createBackNumberBadge(jerseyNumber: number, jerseyHex: string, trimHex: string, s: number): THREE.Mesh {
  const w = 16;
  const h = 12;
  const data = new Uint8Array(w * h * 4);
  const bg = new THREE.Color(jerseyHex);
  const fg = new THREE.Color(trimHex);

  for (let i = 0; i < w * h; i++) {
    data[i * 4] = Math.round(bg.r * 255);
    data[i * 4 + 1] = Math.round(bg.g * 255);
    data[i * 4 + 2] = Math.round(bg.b * 255);
    data[i * 4 + 3] = 255;
  }

  const safeNum = Number.isFinite(jerseyNumber) ? jerseyNumber : 0;
  const digits = String(Math.max(0, Math.min(99, Math.floor(safeNum))));
  const startX = digits.length === 1 ? 6 : 4;
  digits.split('').forEach((ch, dIdx) => {
    const glyph = DIGIT_GLYPHS[ch] ?? DIGIT_GLYPHS['0'] ?? [];
    const ox = startX + dIdx * 5;
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        if (glyph[gy * 3 + gx]) {
          // Flip Y because DataTexture row 0 is bottom
          const py = h - 4 - gy;
          const px = ox + gx;
          const idx = (py * w + px) * 4;
          data[idx] = Math.round(fg.r * 255);
          data[idx + 1] = Math.round(fg.g * 255);
          data[idx + 2] = Math.round(fg.b * 255);
        }
      }
    }
  });

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const badgeMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  badgeMat.userData.ownsMapTexture = true;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.21 * s, 0.18 * s), badgeMat);
  badge.rotation.y = Math.PI;
  badge.position.set(0, 0.04 * s, -0.152 * s);
  return badge;
}

function createBaseballEquipment(s: number, trimHex: string): {
  cap: THREE.Group;
  helmetFlap: THREE.Mesh;
  catcherMask: THREE.Mesh;
  catcherChestPad: THREE.Mesh;
  bat: THREE.Group;
  glove: THREE.Group;
} {
  const capMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.76 });
  const cap = new THREE.Group();
  const crown = new THREE.SphereGeometry(0.099 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  crown.scale(0.9, 0.92, 0.98);
  const crownMesh = new THREE.Mesh(crown, capMat);
  crownMesh.position.set(0, 0.075 * s, 0.008 * s);
  cap.add(crownMesh);

  const brimGeo = new THREE.CylinderGeometry(0.094 * s, 0.094 * s, 0.012 * s, 14, 1, false, -0.88, 1.76);
  const brimMesh = new THREE.Mesh(brimGeo, capMat);
  brimMesh.position.set(0, 0.078 * s, 0.078 * s);
  brimMesh.rotation.x = 0.14;
  cap.add(brimMesh);

  const helmetFlap = new THREE.Mesh(
    new THREE.BoxGeometry(0.022 * s, 0.075 * s, 0.08 * s),
    new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.32, metalness: 0.15 }),
  );
  helmetFlap.position.set(0.088 * s, 0.03 * s, 0.03 * s);
  cap.add(helmetFlap);

  const catcherMask = new THREE.Mesh(
    new THREE.BoxGeometry(0.15 * s, 0.16 * s, 0.04 * s),
    new THREE.MeshStandardMaterial({
      color: '#1b1d20',
      wireframe: true,
      metalness: 0.7,
      roughness: 0.35,
    }),
  );
  catcherMask.position.set(0, 0.05 * s, 0.108 * s);
  cap.add(catcherMask);

  const catcherChestPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.32 * s, 0.42 * s, 0.05 * s),
    new THREE.MeshStandardMaterial({ color: '#242629', roughness: 0.72 }),
  );
  catcherChestPad.position.set(0, -0.02 * s, 0.16 * s);

  // Two-tone Northern White Ash wood bat (pine-tar grip + natural barrel + knob)
  const bat = new THREE.Group();
  const gripMat = new THREE.MeshStandardMaterial({ color: '#472d1b', roughness: 0.65 });
  const ashMat = new THREE.MeshStandardMaterial({ color: '#cfa670', roughness: 0.42 });

  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.018 * s, 10), gripMat);
  bat.add(knob);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * s, 0.014 * s, 0.32 * s, 10), gripMat);
  handle.position.set(0, 0.16 * s, 0);
  bat.add(handle);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.033 * s, 0.016 * s, 0.54 * s, 12), ashMat);
  barrel.position.set(0, 0.59 * s, 0);
  bat.add(barrel);

  // Oiled leather fielding mitt with web pocket
  const glove = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.66 });
  const pocket = new THREE.Mesh(new THREE.SphereGeometry(0.095 * s, 12, 10), leatherMat);
  pocket.scale.set(0.95, 1.15, 0.52);
  glove.add(pocket);

  return { cap, helmetFlap, catcherMask, catcherChestPad, bat, glove };
}

function quatTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][],
): THREE.QuaternionKeyframeTrack {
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

const SHARED_BASEBALL_CLIPS = buildBaseballAnimationClips();

function requireNamedBone(root: THREE.Object3D, boneName: string): THREE.Object3D {
  const found = root.getObjectByName(boneName);
  if (!found) {
    throw new Error(`Athlete rig is missing required bone: ${boneName}`);
  }
  return found;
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
    root.updateMatrixWorld(true);
    let foundMesh: THREE.SkinnedMesh | null = null;
    cloned.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !foundMesh) {
        foundMesh = obj as THREE.SkinnedMesh;
      }
    });
    if (!foundMesh) throw new Error('External athlete template lacked SkinnedMesh');
    skinnedMesh = foundMesh;
    skinnedMesh.material = uniformMaterial;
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

  // Attach cap, helmet ear-flap, catcher mask/chest protector, back number, wood bat, and leather mitt
  const eq = createBaseballEquipment(s, options.trimHex);
  const headBone = requireNamedBone(root, 'mixamorigHead');
  const spine1Bone = requireNamedBone(root, 'mixamorigSpine1');
  const rightHandBone = requireNamedBone(root, 'mixamorigRightHand');
  const leftHandBone = requireNamedBone(root, 'mixamorigLeftHand');

  headBone.add(eq.cap);
  spine1Bone.add(eq.catcherChestPad);
  spine1Bone.add(createBackNumberBadge(options.jerseyNumber, options.jerseyHex, options.trimHex, s));
  (options.throws === 'R' ? rightHandBone : leftHandBone).add(eq.bat);
  (options.throws === 'R' ? leftHandBone : rightHandBone).add(eq.glove);

  // Enforce strict anatomical 1:7.5-1:8 proportion check immediately on creation
  verifyRealisticProportions(root);

  const clips = SHARED_BASEBALL_CLIPS;
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<AthleteAnimName, THREE.AnimationAction>();
  for (const clip of clips) {
    actions.set(clip.name as AthleteAnimName, mixer.clipAction(clip));
  }

  let currentName: AthleteAnimName = 'idle_ready';
  actions.get('idle_ready')?.play();

  const setRoleEquipment = (role: AthleteRigOptions['role']) => {
    eq.bat.visible = role === 'batter';
    eq.glove.visible = role === 'pitcher' || role === 'catcher' || role === 'fielder';
    eq.helmetFlap.visible = role === 'batter' || role === 'runner';
    eq.catcherMask.visible = role === 'catcher';
    eq.catcherChestPad.visible = role === 'catcher';
  };
  setRoleEquipment(options.role);

  return {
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
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      skeleton.dispose();
      disposeObject3DResources(root);
    },
  };
}

export function applyUniformDirtWear(rig: AthleteRigInstance, delta: number): void {
  rig.uniformState.redClayStain = Math.min(1.0, rig.uniformState.redClayStain + Math.max(0, delta));
  const u = rig.uniformMaterial.userData.stainUniform as { value: number } | undefined;
  if (u) u.value = rig.uniformState.redClayStain;
}
