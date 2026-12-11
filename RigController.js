import * as THREE from 'three';

export class RigController {
  constructor(model, options = {}) {
    this.model = model;
    this.smoothSpeed = options.smoothSpeed ?? 10;
    this.bones = {};
    this.restRotations = {};
    this.targetOffsets = {};

    this._collectBones();
    this.saveRestPose();
  }

  _collectBones() {
    this.model.traverse((child) => {
      if (child.isBone) {
        this.bones[child.name] = child;
      }
    });
  }

  saveRestPose() {
    for (const [name, bone] of Object.entries(this.bones)) {
      this.restRotations[name] = {
        x: bone.rotation.x,
        y: bone.rotation.y,
        z: bone.rotation.z,
      };
    }
  }

  setBoneOffset(boneName, dx = 0, dy = 0, dz = 0) {
    if (!this.bones[boneName]) return;
    this.targetOffsets[boneName] = { x: dx, y: dy, z: dz };
  }

  resetAllPose() {
    for (const name of Object.keys(this.targetOffsets)) {
      this.targetOffsets[name] = { x: 0, y: 0, z: 0 };
    }
  }

  // [1] Angkat kedua lengan ke depan
  Tegak() {
    this.setBoneOffset('mixamorigRightArm', 0.6, 0, 0);
    this.setBoneOffset('mixamorigLeftArm', 0.6, 0, 0);
  }

  // [2] Nengok kepala
  poseNengok() {
    this.setBoneOffset('mixamorigHead', -0.2, 0.45, 0);
  }

  // [3] Pose dua tangan (kanan & kiri)
  poseDuaTangan() {
    this.setBoneOffset('mixamorigRightHand', 0, 0, 0.5)
    this.setBoneOffset('mixamorigRightArm', -0.7, 0, -1);
    this.setBoneOffset('mixamorigRightForeArm', -1, 0.5, -1);

    this.setBoneOffset('mixamorigRightHandThumb1', 0.5, 0, 0);
    this.setBoneOffset('mixamorigRightHandThumb2', 0, 0, 0);
    this.setBoneOffset('mixamorigRightHandThumb3', 0, 0, 0);

    // Kanan - telunjuk
    this.setBoneOffset('mixamorigRightHandIndex1', 0, 0, 0);
    this.setBoneOffset('mixamorigRightHandIndex2', 0, 0, 0);
    this.setBoneOffset('mixamorigRightHandIndex3', 0, 0, 0);

    // Kanan - tengah
    this.setBoneOffset('mixamorigRightHandMiddle1', 0.95, 0, 0);
    this.setBoneOffset('mixamorigRightHandMiddle2', 1.05, 0, 0);
    this.setBoneOffset('mixamorigRightHandMiddle3', 0.85, 0, 0);

    // Kanan - manis
    this.setBoneOffset('mixamorigRightHandRing1', 1, 0, 0);
    this.setBoneOffset('mixamorigRightHandRing2', 1.1, 0, 0);
    this.setBoneOffset('mixamorigRightHandRing3', 0.9, 0, 0);

    // Kanan - kelingking
    this.setBoneOffset('mixamorigRightHandPinky1', 1.05, 0, 0);
    this.setBoneOffset('mixamorigRightHandPinky2', 1.15, 0, 0);
    this.setBoneOffset('mixamorigRightHandPinky3', 0.95, 0, 0);


    // ========================================================
    // Kiri
    this.setBoneOffset('mixamorigLeftHand', 0, 0, -0.5);
    this.setBoneOffset('mixamorigLeftArm', -0.7, 0, 1);
    this.setBoneOffset('mixamorigLeftForeArm', -0.5, -0.5, 1.15);

        // Kiri - jempol
    this.setBoneOffset('mixamorigLeftHandThumb1', 0.5, 0, 0);
    this.setBoneOffset('mixamorigLeftHandThumb2', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandThumb3', 0, 0, 0);

    // Kiri - telunjuk
    this.setBoneOffset('mixamorigLeftHandIndex1', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandIndex2', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandIndex3', 0, 0, 0);

    // Kiri - tengah
    this.setBoneOffset('mixamorigLeftHandMiddle1', 0.95, 0, 0);
    this.setBoneOffset('mixamorigLeftHandMiddle2', 1.05, 0, 0);
    this.setBoneOffset('mixamorigLeftHandMiddle3', 0.85, 0, 0);

    // Kiri - manis
    this.setBoneOffset('mixamorigLeftHandRing1', 1, 0, 0);
    this.setBoneOffset('mixamorigLeftHandRing2', 1.1, 0, 0);
    this.setBoneOffset('mixamorigLeftHandRing3', 0.9, 0, 0);

    // Kiri - kelingking
    this.setBoneOffset('mixamorigLeftHandPinky1', 1.05, 0, 0);
    this.setBoneOffset('mixamorigLeftHandPinky2', 1.15, 0, 0);
    this.setBoneOffset('mixamorigLeftHandPinky3', 0.95, 0, 0);


  }

  // [4] Pose tangan kiri menunjuk
 Tunjuk() {
    this.setBoneOffset('mixamorigRightArm', 0.6, 0, 0);

    this.setBoneOffset('mixamorigLeftArm', 0.6, 0, 1.5);
    this.setBoneOffset('mixamorigLeftForeArm', 0, 1, 0);

    // Jempol
    this.setBoneOffset('mixamorigLeftHandThumb1', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandThumb2', 0, 0, -1);
    this.setBoneOffset('mixamorigLeftHandThumb3', 0, 0, -1);

    // Telunjuk
    this.setBoneOffset('mixamorigLeftHandIndex1', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandIndex2', 0, 0, 0);
    this.setBoneOffset('mixamorigLeftHandIndex3', 0, 0, 0);

    // Tengah
    this.setBoneOffset('mixamorigLeftHandMiddle1', 0.95, 0, 0);
    this.setBoneOffset('mixamorigLeftHandMiddle2', 1.05, 0, 0);
    this.setBoneOffset('mixamorigLeftHandMiddle3', 0.85, 0, 0);

    // Manis
    this.setBoneOffset('mixamorigLeftHandRing1', 1, 0, 0);
    this.setBoneOffset('mixamorigLeftHandRing2', 1.1, 0, 0);
    this.setBoneOffset('mixamorigLeftHandRing3', 0.9, 0, 0);

    // Kelingking
    this.setBoneOffset('mixamorigLeftHandPinky1', 1.05, 0, 0);
    this.setBoneOffset('mixamorigLeftHandPinky2', 1.15, 0, 0);
    this.setBoneOffset('mixamorigLeftHandPinky3', 0.95, 0, 0);
  }
  tes() {
    this.setBoneOffset('mixamorigRightArm', 0, 1, 0);
    this.setBoneOffset('mixamorigLeftArm', 0.6, -1, 0);
  }

  update(delta, elapsed = 0) {
    const idleHeadY = Math.sin(elapsed * 1.2) * 0.08;
    const smooth = 1 - Math.exp(-this.smoothSpeed * delta);

    for (const [name, bone] of Object.entries(this.bones)) {
      const base = this.restRotations[name];
      if (!base) continue;

      const offset = this.targetOffsets[name] || { x: 0, y: 0, z: 0 };
      const extraY = name === 'mixamorigHead' ? idleHeadY : 0;

      const goalX = base.x + offset.x;
      const goalY = base.y + offset.y + extraY;
      const goalZ = base.z + offset.z;

      bone.rotation.x = THREE.MathUtils.lerp(bone.rotation.x, goalX, smooth);
      bone.rotation.y = THREE.MathUtils.lerp(bone.rotation.y, goalY, smooth);
      bone.rotation.z = THREE.MathUtils.lerp(bone.rotation.z, goalZ, smooth);
    }
  }
}