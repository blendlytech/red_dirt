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
      return plankSeam * (0.65 + fbm(u, v * 4, 8, 303) * 0.35);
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

export function disposePbrSurfaceSet(set: PbrSurfaceSet): void {
  for (const surface of [set.redClay, set.bermudaGrass, set.weatheredTimber, set.corrugatedTin]) {
    surface.map.dispose();
    surface.normalMap.dispose();
    surface.roughnessMap.dispose();
  }
}

export function disposeObject3DResources(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const rawMat = mesh.material;
    const mats = Array.isArray(rawMat) ? rawMat : rawMat ? [rawMat] : [];
    for (const mat of mats) {
      if (!seenMats.has(mat)) {
        seenMats.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        // Only dispose owned non-shared textures (e.g. per-athlete back number badge)
        if (std.userData?.ownsMapTexture && std.map) {
          std.map.dispose();
        }
        mat.dispose();
      }
    }
  });
}
