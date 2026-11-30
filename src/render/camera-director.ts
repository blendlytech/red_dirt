import * as THREE from 'three';
import type { Vec3 } from '../sim/coordinates';

export type CameraMode = 'batter' | 'pitcher' | 'broadcast_high' | 'fielding_follow';

interface CameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

const STATIC_POSES: Record<Exclude<CameraMode, 'fielding_follow'>, CameraPose> = {
  batter: {
    pos: new THREE.Vector3(0.0, 1.58, 3.85),
    look: new THREE.Vector3(0.0, 1.05, -18.44),
    fov: 42,
  },
  pitcher: {
    pos: new THREE.Vector3(0.55, 2.55, -24.2),
    look: new THREE.Vector3(0.0, 0.85, 0.0),
    fov: 38,
  },
  broadcast_high: {
    pos: new THREE.Vector3(4.5, 12.8, 16.5),
    look: new THREE.Vector3(0.0, 0.8, -26.0),
    fov: 46,
  },
};

export class CameraDirector {
  private mode: CameraMode = 'batter';
  private readonly targetPos = new THREE.Vector3().copy(STATIC_POSES.batter.pos);
  private readonly targetLook = new THREE.Vector3().copy(STATIC_POSES.batter.look);
  private readonly currentPos = new THREE.Vector3().copy(STATIC_POSES.batter.pos);
  private readonly currentLook = new THREE.Vector3().copy(STATIC_POSES.batter.look);
  private shakeTimer = 0;

  constructor(public readonly camera: THREE.PerspectiveCamera) {
    this.setMode('batter', true);
  }

  get currentMode(): CameraMode {
    return this.mode;
  }

  setMode(mode: CameraMode, snapImmediate = false): void {
    this.mode = mode;
    if (mode === 'fielding_follow') {
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      return;
    }
    const p = STATIC_POSES[mode];
    this.targetPos.copy(p.pos);
    this.targetLook.copy(p.look);
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    if (snapImmediate) {
      this.currentPos.copy(p.pos);
      this.camera.position.copy(p.pos);
      this.currentLook.copy(p.look);
      this.camera.lookAt(this.currentLook);
    }
  }

  triggerContactImpulse(): void {
    this.shakeTimer = 0.14;
  }

  update(dt: number, liveBallPos?: Vec3): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    if (this.mode === 'fielding_follow' && liveBallPos) {
      this.targetLook.set(liveBallPos[0], Math.max(0.6, liveBallPos[1] * 0.6), liveBallPos[2]);
      this.targetPos.set(
        liveBallPos[0] * 0.45,
        Math.max(8.5, 9.5 + liveBallPos[1] * 0.45),
        Math.min(18.0, liveBallPos[2] * 0.35 + 16.0),
      );
    }

    const alpha = 1 - Math.exp(-7.5 * safeDt);
    this.currentPos.lerp(this.targetPos, alpha);
    this.currentLook.lerp(this.targetLook, alpha);
    this.camera.position.copy(this.currentPos);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
      this.camera.position.y += Math.sin(this.shakeTimer * 90) * 0.035;
    }

    this.camera.lookAt(this.currentLook);
  }
}
