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
    expect(surfaces.bermudaGrass.roughnessMap.image.data.byteLength).toBe(64 * 64 * 4);
    expect(surfaces.corrugatedTin.metalness).toBeGreaterThan(0.5);
  });
});
