import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyUniformDirtWear,
  createAthleteRig,
  verifyRealisticProportions,
} from '../../src/render/athlete-rig';

describe('Anatomically Realistic 1:7.7 Skinned Ballplayer Rig & Proportion Guard', () => {
  it('constructs a 19-bone mixamorig SkinnedMesh with realistic 1:7.5-1:8 head-to-body ratio (~0.129)', () => {
    const rig = createAthleteRig({
      heightMeters: 1.85,
      jerseyHex: '#f2ede2',
      trimHex: '#8c2318',
      skinHex: '#d19c78',
      jerseyNumber: 25,
      role: 'batter',
      throws: 'R',
    });

    rig.root.updateMatrixWorld(true);
    const ratio = verifyRealisticProportions(rig.root);
    expect(ratio).toBeGreaterThan(0.115);
    expect(ratio).toBeLessThanOrEqual(0.145);
    expect(rig.skinnedMesh.isSkinnedMesh).toBe(true);
    expect(rig.skeleton.bones.length).toBeGreaterThanOrEqual(19);
    expect(rig.clips.map((c) => c.name)).toEqual(
      expect.arrayContaining([
        'idle_ready',
        'pitch_delivery',
        'bat_swing',
        'grounder_scoop',
        'sprint',
        'dirt_slide',
      ]),
    );
  });

  it('rejects bobblehead / exaggerated head proportions > 0.155 with a hard error', () => {
    const rig = createAthleteRig({
      heightMeters: 1.84,
      jerseyHex: '#ffffff',
      trimHex: '#1f3247',
      skinHex: '#b87d56',
      jerseyNumber: 9,
      role: 'fielder',
      throws: 'R',
    });
    const headEnd = rig.root.getObjectByName('mixamorigHeadTop_End')!;
    headEnd.position.y *= 2.2;
    rig.root.updateMatrixWorld(true);

    expect(() => verifyRealisticProportions(rig.root)).toThrow(/Exaggerated head ratio/i);
  });

  it('accumulates progressive uRedClayStain wear and switches equipment visibility by role', () => {
    const rig = createAthleteRig({
      heightMeters: 1.82,
      jerseyHex: '#d8dce0',
      trimHex: '#c45a28',
      skinHex: '#8d5838',
      jerseyNumber: 6,
      role: 'fielder',
      throws: 'R',
    });
    expect(rig.gloveProp.visible).toBe(true);
    expect(rig.batProp.visible).toBe(false);

    rig.setRoleEquipment('batter');
    expect(rig.batProp.visible).toBe(true);
    expect(rig.gloveProp.visible).toBe(false);

    applyUniformDirtWear(rig, 0.45);
    expect(rig.uniformState.redClayStain).toBeCloseTo(0.45, 4);

    const dummyScene = new THREE.Scene();
    dummyScene.add(rig.root);
    rig.setAnimation('sprint', 0.25);
    rig.update(0.1);
    expect(rig.activeClipName).toBe('sprint');
  });
});
