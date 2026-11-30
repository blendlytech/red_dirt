export type QualityPresetName = 'integrated' | 'balanced' | 'ultra';

export interface QualityPresetConfig {
  name: QualityPresetName;
  label: string;
  pixelRatioCap: number;
  realtimeShadows: boolean;
  shadowMapSize: number;
  crowdMode: 'billboard_atlas' | 'instanced_low' | 'instanced_high';
  crowdCount: number;
  dustParticles: boolean;
  floodlightVolumetrics: boolean;
  textureSize: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityPresetName, QualityPresetConfig>> = {
  integrated: {
    name: 'integrated',
    label: 'Integrated GPU (60 FPS Low-VRAM)',
    pixelRatioCap: 1.0,
    realtimeShadows: false,
    shadowMapSize: 512,
    crowdMode: 'billboard_atlas',
    crowdCount: 120,
    dustParticles: false,
    floodlightVolumetrics: false,
    textureSize: 256,
  },
  balanced: {
    name: 'balanced',
    label: 'Balanced (Steam Deck / Mid-Range)',
    pixelRatioCap: 1.5,
    realtimeShadows: true,
    shadowMapSize: 1024,
    crowdMode: 'instanced_low',
    crowdCount: 320,
    dustParticles: true,
    floodlightVolumetrics: false,
    textureSize: 512,
  },
  ultra: {
    name: 'ultra',
    label: 'Ultra (Desktop GPU / Showcase)',
    pixelRatioCap: 2.0,
    realtimeShadows: true,
    shadowMapSize: 2048,
    crowdMode: 'instanced_high',
    crowdCount: 750,
    dustParticles: true,
    floodlightVolumetrics: true,
    textureSize: 512,
  },
};

export function chooseInitialQualityPreset(unmaskedRenderer: string): QualityPresetName {
  const r = unmaskedRenderer.toLowerCase();
  if (
    r.includes('uhd graphics') ||
    r.includes('hd graphics') ||
    r.includes('pentium') ||
    r.includes('celeron') ||
    r.includes('swiftshader') ||
    r.includes('llvmpipe') ||
    r.includes('basic render')
  ) {
    return 'integrated';
  }
  if (
    r.includes('steam deck') ||
    r.includes('custom gpu 0405') ||
    r.includes('iris') ||
    r.includes('radeon graphics')
  ) {
    return 'balanced';
  }
  return 'ultra';
}

export function detectRendererString(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
): string {
  if (!gl) return 'Intel UHD Graphics 605';
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) {
    const str = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
    if (typeof str === 'string' && str.length > 0) return str;
  }
  return String(gl.getParameter(gl.RENDERER) ?? 'Unknown WebGL');
}

export function attachWebGlContextRecovery(
  canvas: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>,
  onLost: () => void,
  onRestored: () => void,
): () => void {
  const handleLost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  const handleRestored = () => {
    onRestored();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);
  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}
