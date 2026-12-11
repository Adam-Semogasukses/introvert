import * as THREE from 'three';

// Two-bone IK analitis yang benar untuk bone three.js (quat lokal Mixamo).
// Strategi: hitung posisi siku ideal di world (law of cosines + pole), lalu
// putar bone shoulder agar child-elbow mengarah ke siku ideal, kemudian putar
// bone elbow agar hand mengarah ke target. Semua rotasi diterapkan sebagai
// delta world: localBaru = parentWorld^-1 * (deltaWorld * worldLama).
// Aman terhadap rest quaternion arbitrary (Mixamo), tidak mengasumsikan identity.

const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _E = new THREE.Vector3();
const _axis = new THREE.Vector3(), _pole = new THREE.Vector3(), _dir = new THREE.Vector3();
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3();
const _qTmp = new THREE.Quaternion(), _qTmp2 = new THREE.Quaternion();

function quatDirToDir(from, to, out) {
  const d = THREE.MathUtils.clamp(from.dot(to), -1, 1);
  if (d > 0.99999) return out.identity();
  if (d < -0.99999) {
    const ax = Math.abs(from.x) < 0.9 ? _axis.set(1, 0, 0) : _axis.set(0, 1, 0);
    ax.addScaledVector(from, -ax.dot(from)).normalize();
    return out.setFromAxisAngle(ax, Math.PI);
  }
  _axis.crossVectors(from, to).normalize();
  return out.setFromAxisAngle(_axis, Math.acos(d));
}

// Terapkan rotasi delta di world space ke bone: local = parentWorld^-1 * deltaWorld * worldLama
function applyWorldDelta(bone, deltaWorldQuat) {
  bone.parent.getWorldQuaternion(_qTmp);              // parentWorld
  bone.getWorldQuaternion(_qTmp2);                    // worldLama
  const desiredWorld = deltaWorldQuat.clone().multiply(_qTmp2);
  bone.quaternion.copy(_qTmp.clone().invert().multiply(desiredWorld));
}

// poleDir: arah siku "ingin" pergi di world (vector, tidak perlu ternormalisasi).
// Mengembalikan { reached: bool, err: jarak hand->target setelah solve }
export function solveTwoBoneIK(a, b, end, targetWorld, poleDir) {
  // posisi world saat ini
  a.getWorldPosition(_A);
  b.getWorldPosition(_B);
  end.getWorldPosition(_E);
  const L1 = _A.distanceTo(_B);      // upper arm
  const L2 = _B.distanceTo(_E);      // forearm
  if (L1 < 1e-6 || L2 < 1e-6) return { reached: false, err: 999 };

  _dir.copy(targetWorld).sub(_A);
  let dist = _dir.length();
  const maxReach = (L1 + L2) * 0.999;
  const minReach = Math.abs(L1 - L2) * 1.001 + 1e-4;
  let clamped = false;
  if (dist > maxReach) { _dir.multiplyScalar(maxReach / dist); dist = maxReach; clamped = true; }
  if (dist < minReach) { _dir.multiplyScalar(minReach / Math.max(dist, 1e-6)); dist = minReach; clamped = true; }
  _dir.divideScalar(dist); // unit A -> target ter-clamp
  const target = _pa.copy(_A).addScaledVector(_dir, dist).clone();

  // Kosinus sudut di shoulder antara A->target dan A->elbow (law of cosines)
  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const angA = Math.acos(cosA);

  // Basis siku: komponen pole yang ortogonal terhadap A->target
  _pole.copy(poleDir).normalize();
  _axis.copy(_pole).addScaledVector(_dir, -_pole.dot(_dir));
  if (_axis.lengthSq() < 1e-8) {
    // pole sejajar target: pakai sumbu sembarang yang ortogonal
    _axis.set(1, 0, 0);
    if (Math.abs(_axis.dot(_dir)) > 0.9) _axis.set(0, 1, 0);
    _axis.addScaledVector(_dir, -_axis.dot(_dir));
  }
  _axis.normalize();
  // arah A->elbow = rotasi A->target sebesar angA mengelilingi sumbu = dir x axis (menuju pole)
  const bendAxis = new THREE.Vector3().crossVectors(_dir, _axis).normalize();
  const elbowDir = _dir.clone().applyAxisAngle(bendAxis, angA);
  const elbowPos = _A.clone().addScaledVector(elbowDir, L1);

  // 1) Putar shoulder (a) agar elbow (b) pindah ke elbowPos
  const curUpperDir = _B.clone().sub(_A).normalize();
  const dqA = quatDirToDir(curUpperDir, elbowDir, new THREE.Quaternion()).clone();
  applyWorldDelta(a, dqA);

  // update world setelah shoulder berubah
  a.updateWorldMatrix(true, true);
  b.getWorldPosition(_B);
  end.getWorldPosition(_E);

  // 2) Putar elbow (b) agar hand (end) mengarah ke target
  const wantForeDir = target.clone().sub(_B).normalize();
  const curForeDir = _E.clone().sub(_B).normalize();
  const dqB = quatDirToDir(curForeDir, wantForeDir, new THREE.Quaternion()).clone();
  applyWorldDelta(b, dqB);
  b.updateWorldMatrix(true, true);

  end.getWorldPosition(_E);
  const err = _E.distanceTo(targetWorld);
  return { reached: !clamped && err < 0.02, err, clamped };
}
