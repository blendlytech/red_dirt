import * as THREE from 'three';
import type { SurfaceZone } from '../../sim/dirt-fielding';
import type { StadiumId } from '../../sim/rules-engine';

export interface OutfieldWallSample {
  distanceMeters: number;
  wallHeightMeters: number;
  surfaceZone: SurfaceZone;
}

export interface BuiltStadium3D {
  id: StadiumId;
  displayName: string;
  clayRoughness: number;
  skyColorHex: number;
  fogColorHex: number;
  fogDensity: number;
  lightTowerCount: number;
  group: THREE.Group;
  getWallAtSprayRad(sprayRad: number): OutfieldWallSample;
  dispose(): void;
}
