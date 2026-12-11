import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import GUI from 'lil-gui';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x181818);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 1000);
camera.position.set(0, 1.5, 4);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);
controls.update();

scene.add(new THREE.AmbientLight(0xffffff, 1.0));
const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

scene.add(new THREE.GridHelper(10, 10, 0x525252, 0x262626));

let model = null;
let bones = [];
let boneMap = {};
let axesData = [];

const infoDiv = document.getElementById('info');
const gui = new GUI({ container: document.getElementById('panel') });

const state = {
  selectedBone: '',
  rotX: 0, rotY: 0, rotZ: 0,
  showAxes: true,
  showLabels: true,
  view: 'front'
};

const loader = new GLTFLoader();
loader.load('./Pria.glb', (gltf) => {
  model = gltf.scene;
  scene.add(model);

  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);

  // Collect bones
  model.traverse((child) => {
    if (child.isBone) {
      bones.push(child);
      boneMap[child.name] = child;
    }
  });

  // Dump rest bone axes world (untuk retarget.py Fase 3) ke docs/rest-bone-axes.json
  dumpRestAxes(model, boneMap);

  // Skeleton helper
  const skeletonHelper = new THREE.SkeletonHelper(model);
  scene.add(skeletonHelper);

  // Axes helper per bone
  const axesGroup = new THREE.Group();
  scene.add(axesGroup);
  bones.forEach((bone) => {
    const axes = new THREE.AxesHelper(0.15);
    bone.add(axes);
  });

  // Analyze axes
  analyzeBones();

  // Build GUI
  buildGUI();

  infoDiv.textContent = `Loaded ${bones.length} bones. See console & docs/axes.md`;
  console.log('Bones:', bones.map(b => b.name));
}, undefined, (err) => {
  console.error('Failed to load GLB:', err);
  infoDiv.textContent = 'Failed to load model';
});

function dumpRestAxes(modelRoot, map) {
  scene.updateMatrixWorld(true);
  const out = {};
  for (const [name, bone] of Object.entries(map)) {
    const wp = new THREE.Vector3(); bone.getWorldPosition(wp);
    let dir = [0, -1, 0];
    const child = bone.children.find((c) => c.isBone);
    if (child) {
      const cw = new THREE.Vector3(); child.getWorldPosition(cw);
      const d = cw.sub(wp);
      if (d.lengthSq() > 1e-12) { d.normalize(); dir = [d.x, d.y, d.z]; }
    }
    out[name] = { posWorld: [wp.x, wp.y, wp.z], boneDirWorld: dir,
      restQuatLocal: [bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w] };
  }
  window.__restAxes = out;
  console.log('[rest-axes] copas ke docs/rest-bone-axes.json:\n' + JSON.stringify(out, null, 1));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
  a.download = 'rest-bone-axes.json'; a.click();
  console.log('[rest-axes] file terunduh otomatis: rest-bone-axes.json');
}

function analyzeBones() {
  axesData = [];
  const worldQuat = new THREE.Quaternion();
  const worldPos = new THREE.Vector3();

  bones.forEach((bone) => {
    bone.getWorldQuaternion(worldQuat);
    bone.getWorldPosition(worldPos);

    // Local axes in world space
    const localX = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuat);
    const localY = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQuat);
    const localZ = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuat);

    // Bone direction (to first child)
    let boneDir = null;
    if (bone.children.length > 0 && bone.children[0].isBone) {
      const childWorldPos = new THREE.Vector3();
      bone.children[0].getWorldPosition(childWorldPos);
      boneDir = childWorldPos.clone().sub(worldPos).normalize();
    }

    // Euler from quaternion
    const euler = new THREE.Euler().setFromQuaternion(bone.quaternion, 'XYZ');
    const eulerDeg = {
      x: THREE.MathUtils.radToDeg(euler.x),
      y: THREE.MathUtils.radToDeg(euler.y),
      z: THREE.MathUtils.radToDeg(euler.z)
    };

    const entry = {
      name: bone.name,
      restPos: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
      restQuat: { x: bone.quaternion.x, y: bone.quaternion.y, z: bone.quaternion.z, w: bone.quaternion.w },
      eulerDeg,
      localX: { x: localX.x, y: localX.y, z: localX.z },
      localY: { y: localY.y, z: localY.z, x: localY.x },
      localZ: { x: localZ.x, y: localZ.y, z: localZ.z },
      boneDir: boneDir ? { x: boneDir.x, y: boneDir.y, z: boneDir.z } : null,
      worldPos: { x: worldPos.x, y: worldPos.y, z: worldPos.z }
    };
    axesData.push(entry);

    console.log(`Bone: ${bone.name}`);
    console.log(`  Rest pos: (${bone.position.x.toFixed(4)}, ${bone.position.y.toFixed(4)}, ${bone.position.z.toFixed(4)})`);
    console.log(`  Euler (deg): X=${eulerDeg.x.toFixed(2)}, Y=${eulerDeg.y.toFixed(2)}, Z=${eulerDeg.z.toFixed(2)}`);
    console.log(`  Local X in world: (${localX.x.toFixed(3)}, ${localX.y.toFixed(3)}, ${localZ.z.toFixed(3)})`);
    console.log(`  Local Y in world: (${localY.x.toFixed(3)}, ${localY.y.toFixed(3)}, ${localY.z.toFixed(3)})`);
    console.log(`  Local Z in world: (${localZ.x.toFixed(3)}, ${localZ.y.toFixed(3)}, ${localZ.z.toFixed(3)})`);
    if (boneDir) console.log(`  Bone direction: (${boneDir.x.toFixed(3)}, ${boneDir.y.toFixed(3)}, ${boneDir.z.toFixed(3)})`);
  });

  // Determine model front/up from hips, feet, head
  const hips = boneMap['mixamorig:Hips'];
  const leftFoot = boneMap['mixamorig:LeftFoot'];
  const rightFoot = boneMap['mixamorig:RightFoot'];
  const head = boneMap['mixamorig:Head'];

  if (hips && leftFoot && rightFoot && head) {
    const hipsPos = new THREE.Vector3();
    const leftFootPos = new THREE.Vector3();
    const rightFootPos = new THREE.Vector3();
    const headPos = new THREE.Vector3();
    hips.getWorldPosition(hipsPos);
    leftFoot.getWorldPosition(leftFootPos);
    rightFoot.getWorldPosition(rightFootPos);
    head.getWorldPosition(headPos);

    const up = headPos.clone().sub(hipsPos).normalize();
    const footMid = leftFootPos.clone().add(rightFootPos).multiplyScalar(0.5);
    const forward = hipsPos.clone().sub(footMid).normalize();
    // Ensure forward is roughly horizontal
    forward.y = 0;
    forward.normalize();

    console.log('\n=== MODEL ORIENTATION ===');
    console.log('Up vector (hips->head):', up.toArray().map(v => v.toFixed(3)));
    console.log('Forward vector (footMid->hips):', forward.toArray().map(v => v.toFixed(3)));
    console.log('Model front is +Z or -Z? Check forward vector Z component.');
  }
}

function buildGUI() {
  const boneNames = bones.map(b => b.name);
  state.selectedBone = boneNames[0] || '';

  gui.add(state, 'selectedBone', boneNames).name('Bone').onChange((name) => {
    const bone = boneMap[name];
    if (bone) {
      state.rotX = THREE.MathUtils.radToDeg(bone.rotation.x);
      state.rotY = THREE.MathUtils.radToDeg(bone.rotation.y);
      state.rotZ = THREE.MathUtils.radToDeg(bone.rotation.z);
      gui.controllers.forEach(c => { if (c.property === 'rotX' || c.property === 'rotY' || c.property === 'rotZ') c.updateDisplay(); });
    }
  });

  gui.add(state, 'rotX', -180, 180).name('Rot X').onChange(v => {
    const bone = boneMap[state.selectedBone];
    if (bone) bone.rotation.x = THREE.MathUtils.degToRad(v);
  });
  gui.add(state, 'rotY', -180, 180).name('Rot Y').onChange(v => {
    const bone = boneMap[state.selectedBone];
    if (bone) bone.rotation.y = THREE.MathUtils.degToRad(v);
  });
  gui.add(state, 'rotZ', -180, 180).name('Rot Z').onChange(v => {
    const bone = boneMap[state.selectedBone];
    if (bone) bone.rotation.z = THREE.MathUtils.degToRad(v);
  });

  gui.add({ reset: () => {
    const bone = boneMap[state.selectedBone];
    if (bone) {
      bone.rotation.set(0, 0, 0);
      state.rotX = 0; state.rotY = 0; state.rotZ = 0;
      gui.controllers.forEach(c => { if (c.property === 'rotX' || c.property === 'rotY' || c.property === 'rotZ') c.updateDisplay(); });
    }
  } }, 'reset').name('Reset Bone');

  gui.add({ copyPose: () => {
    const pose = {};
    bones.forEach(b => {
      pose[b.name] = {
        x: THREE.MathUtils.radToDeg(b.rotation.x),
        y: THREE.MathUtils.radToDeg(b.rotation.y),
        z: THREE.MathUtils.radToDeg(b.rotation.z)
      };
    });
    navigator.clipboard.writeText(JSON.stringify(pose, null, 2));
    console.log('Pose copied to clipboard:', pose);
    alert('Pose copied to clipboard!');
  } }, 'copyPose').name('Copy Pose as JSON');

  gui.add(state, 'showAxes').name('Show Axes').onChange(v => {
    scene.traverse(c => { if (c.isAxesHelper) c.visible = v; });
  });

  // View presets
  const viewObj = {
    front: () => { camera.position.set(0, 1.5, 4); controls.target.set(0, 1, 0); controls.update(); },
    side: () => { camera.position.set(4, 1.5, 0); controls.target.set(0, 1, 0); controls.update(); },
    top: () => { camera.position.set(0, 5, 0.01); controls.target.set(0, 1, 0); controls.update(); }
  };
  gui.add(viewObj, 'front').name('View Front');
  gui.add(viewObj, 'side').name('View Side');
  gui.add(viewObj, 'top').name('View Top');

  // OrbitControls toggle
  gui.add(controls, 'enabled').name('OrbitControls');
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
