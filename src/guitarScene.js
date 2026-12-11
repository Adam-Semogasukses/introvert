import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import GUI from 'lil-gui';
import { buildGuitar, buildAmp, makeCableMesh, updateCable } from './guitar.js';
import { solveTwoBoneIK } from './ik.js';

// ===========================================================================
// Scene gitar v2 — procedural bersih (video-layer lama DIBUANG: retarget-nya
// terbukti meloncat 165-180°/frame dan merusak pose, lihat docs/worklog.md).
// Semua gerak dihitung dari audio-analysis.json + target IK di gitar.
// Audio = master clock. Karakter menghadap +X di rest pose GLB; seluruh
// rig dinormalisasi supaya menghadap +Z dan berdiri di lantai (y=0).
// ===========================================================================

const B = {
  hips: 'mixamorig:Hips', spine: 'mixamorig:Spine', spine1: 'mixamorig:Spine1', spine2: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck', head: 'mixamorig:Head',
  lShoulder: 'mixamorig:LeftShoulder', lArm: 'mixamorig:LeftArm', lFore: 'mixamorig:LeftForeArm', lHand: 'mixamorig:LeftHand',
  rShoulder: 'mixamorig:RightShoulder', rArm: 'mixamorig:RightArm', rFore: 'mixamorig:RightForeArm', rHand: 'mixamorig:RightHand',
  lUpLeg: 'mixamorig:LeftUpLeg', lLeg: 'mixamorig:LeftLeg', lFoot: 'mixamorig:LeftFoot',
  rUpLeg: 'mixamorig:RightUpLeg', rLeg: 'mixamorig:RightLeg', rFoot: 'mixamorig:RightFoot',
};
// nama di GLB versi browser: "mixamorigHips" (titik dua hilang). Pencarian fleksibel:
// cocokkan berdasarkan suffix setelah "mixamorig:" (toleran ada/tidak titik dua).
function findBone(boneMap, suffix) {
  if (boneMap[suffix]) return boneMap[suffix];
  const want = suffix.replace(/^mixamorig:/i, '').toLowerCase();
  const keys = Object.keys(boneMap);
  const hit = keys.find(k => k.toLowerCase().replace(/^mixamorig:?/i, '').endsWith(want));
  return hit ? boneMap[hit] : undefined;
}
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const CHORDS = [ // posisi tangan kiri di neck (parameter u sepanjang neck 0=body,1=nut) + curl jari
  { u: 0.72, name: 'power-ish' }, { u: 0.55, name: 'mid' }, { u: 0.80, name: 'high' }, { u: 0.62, name: 'low-mid' },
];

const params = {
  playing: false,
  audioOffsetMs: 0, loop: true,
  headbang: 1.0, stance: 1.0, strumAmt: 1.0,
  showSkeleton: false, showBeat: true,
  // fine-tune gitar (offset world dari jangkar chest)
  gOffX: 0, gOffY: 0, gOffZ: 0, gRotX: 0, gRotY: 0, gRotZ: 0, gScale: 1,
  // amp
  ampX: 1.05, ampZ: -0.55, ampRotY: -0.35,
  // fitur verifikasi/debug
  timeOverride: -1, // >=0: paksa waktu animasi (untuk screenshot deterministik)
  camView: 'front',
};

const gui = new GUI();
const guiPlay = gui.add(params, 'playing').name('▶ Play / Pause');
guiPlay.onChange(v => setPlaying(v));
const fA = gui.addFolder('Audio / Sinkron');
fA.add(params, 'audioOffsetMs', -500, 500, 1).name('Offset audio (ms)');
fA.add(params, 'loop').name('Loop lagu');
const fM = gui.addFolder('Motion');
fM.add(params, 'headbang', 0, 2, 0.01).name('Intensitas headbang');
fM.add(params, 'stance', 0, 2, 0.01).name('Amplitudo stance');
fM.add(params, 'strumAmt', 0, 2, 0.01).name('Amplitudo strum');
const fG = gui.addFolder('Gitar (fine-tune)');
fG.add(params, 'gOffX', -0.3, 0.3, 0.005).name('Offset X');
fG.add(params, 'gOffY', -0.3, 0.3, 0.005).name('Offset Y');
fG.add(params, 'gOffZ', -0.3, 0.3, 0.005).name('Offset Z');
fG.add(params, 'gRotX', -0.6, 0.6, 0.01).name('Rot X');
fG.add(params, 'gRotY', -0.6, 0.6, 0.01).name('Rot Y');
fG.add(params, 'gRotZ', -0.6, 0.6, 0.01).name('Rot Z');
fG.add(params, 'gScale', 0.7, 1.4, 0.01).name('Skala');
const fAmp = gui.addFolder('Amp');
fAmp.add(params, 'ampX', -2.5, 2.5, 0.01).name('Pos X');
fAmp.add(params, 'ampZ', -2.5, 1.5, 0.01).name('Pos Z');
fAmp.add(params, 'ampRotY', -Math.PI, Math.PI, 0.01).name('Rot Y');
gui.add(params, 'showSkeleton').name('SkeletonHelper');
gui.add(params, 'showBeat').name('Visualisasi beat');
gui.add(params, 'camView', ['front', 'side', 'three-quarter', 'top']).name('Kamera').onChange(applyCamPreset);

let audio = null;
function setPlaying(p) {
  params.playing = p; guiPlay.updateDisplay();
  const btn = document.getElementById('playBtn');
  if (btn) btn.textContent = p ? '⏸ Pause' : '▶ Main Gitar (Play)';
  if (!audio) return;
  if (p) audio.play().catch(() => {}); else audio.pause();
}
let cameraRef = null, controlsRef = null, targetRef = null;
function applyCamPreset() {
  if (!cameraRef || !controlsRef || !targetRef) return;
  const t = targetRef.clone();
  const d = 3.1;
  if (params.camView === 'front') cameraRef.position.set(t.x, t.y + 0.25, t.z + d);
  else if (params.camView === 'side') cameraRef.position.set(t.x + d, t.y + 0.2, t.z);
  else if (params.camView === 'top') cameraRef.position.set(t.x, t.y + d, t.z + 0.35);
  else cameraRef.position.set(t.x + d * 0.72, t.y + 0.45, t.z + d * 0.72);
  controlsRef.target.copy(t);
  controlsRef.update();
}

const clamp01 = v => Math.max(0, Math.min(1, v));
const lerp = THREE.MathUtils.lerp;
function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

async function boot() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141519);
  scene.fog = new THREE.Fog(0x141519, 8, 22);
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.01, 100);
  camera.position.set(0, 1.05, 3.0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(devicePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.55;
  cameraRef = camera; controlsRef = controls;

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2118, 0.75));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.4);
  key.position.set(2.2, 3.4, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 3; key.shadow.camera.bottom = -1;
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 0.9); rim.position.set(-2.5, 1.8, -2.2); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55); fill.position.set(-1.5, 1.2, 3); scene.add(fill);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e1f24, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grid = new THREE.GridHelper(8, 16, 0x3c3f47, 0x26282e); grid.position.y = 0.002;
  grid.material.transparent = true; grid.material.opacity = 0.5; scene.add(grid);

  // --- data ---
  const [aa] = await Promise.all([
    fetch('./public/anim/audio-analysis.json').then(r => r.json()),
  ]);
  const beats = aa.beats || [], downbeats = aa.downbeats && aa.downbeats.length ? aa.downbeats : beats.filter((_, i) => i % 4 === 0);
  const onsets = aa.onsets || beats;
  const energy = aa.energy || [];
  const sections = aa.sections || [];
  const bpm = aa.bpm || 132.5;
  const beatLen = 60 / bpm;

  audio = new Audio('./assets/song.mp3');
  audio.preload = 'auto';
  const playBtn = document.getElementById('playBtn');
  if (playBtn) playBtn.addEventListener('click', () => setPlaying(!params.playing));
  window.__rigitar = { params, audio, setPlaying, get time() { return animTime; } };

  // --- model karakter ---
  const gltf = await new GLTFLoader().loadAsync('./Pria.glb');
  const model = gltf.scene;
  // GLB berisi DUA mesh skinned bertumpuk (Tripo + Mixamo). Sembunyikan semua
  // except mesh yang skin-nya memakai bone mixamorig (65 bone). Akar masalah #1 di rec1.
  let mixamoMeshes = 0;
  const mixamoRoots = [];
  model.traverse(o => {
    if (o.isMesh && o.geometry) {
      const joints = o.skeleton?.bones || [];
      const isMixamo = joints.some(b => /mixamorig/i.test(b.name));
      o.visible = isMixamo;
      if (isMixamo) { mixamoMeshes++; mixamoRoots.push(o); }
      o.castShadow = true; o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });
  // Sembunyikan juga armature Tripo non-mixamo sepenuhnya agar bbox hanya dari mesh Mixamo.
  model.traverse(o => {
    if (o.isBone && !/mixamorig/i.test(o.name)) {
      // biarkan node (jangan ganggu skin Mixamo), hanya mesh yang disembunyikan di atas.
    }
  });
  scene.add(model);
  const boneMap = {};
  model.traverse(c => { if (c.isBone) boneMap[c.name] = c; });
  console.log('[guitar] visible skinned meshes:', mixamoMeshes, 'total bones:', Object.keys(boneMap).length);
  const bone = (suffixKey) => findBone(boneMap, B[suffixKey]);

  // Normalisasi: bbox HANYA dari mesh Mixamo yang terlihat (Tripo disembunyikan
  // ikut terhitung Box3.setFromObject bila visible=false? tidak — aman, tapi
  // kita hitung eksplisit dari mixamoRoots agar pasti bersih).
  const rigRoot = new THREE.Group(); rigRoot.name = 'RigRoot';
  rigRoot.add(model); scene.add(rigRoot);
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  for (const m of mixamoRoots) rawBox.expandByObject(m);
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const SCALE = 1.72 / Math.max(rawSize.y, 1e-5);
  rigRoot.rotation.y = -Math.PI / 2; // +X (hadap model) -> +Z world
  rigRoot.scale.setScalar(SCALE);
  model.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
  rigRoot.updateMatrixWorld(true);
  const normBox = new THREE.Box3();
  for (const m of mixamoRoots) normBox.expandByObject(m);
  console.log('[guitar] normalized bbox min', normBox.min.toArray().map(v => +v.toFixed(3)), 'max', normBox.max.toArray().map(v => +v.toFixed(3)));

  // --- gitar + amp + kabel + beat dot ---
  const guitar = buildGuitar(); scene.add(guitar);
  const amp = buildAmp(); scene.add(amp);
  const cable = makeCableMesh(); scene.add(cable);
  const beatMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0 });
  const beatDot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), beatMat);
  beatDot.position.set(-0.95, 2.05, 0.2); scene.add(beatDot);

  const helper = new THREE.SkeletonHelper(model);
  helper.visible = false; scene.add(helper);

  // Strap visual: pita dari bahu (LeftShoulder world) ke strapTop gitar.
  // Dibuat ulang tiap frame mengikuti posisi bone/gitar aktual (TubeGeometry kecil).
  const strapMesh = new THREE.Mesh(new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 0.3, -0.1)]), 12, 0.014, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x191919, roughness: 0.92 }));
  strapMesh.name = 'ShoulderStrap'; strapMesh.castShadow = true; scene.add(strapMesh);

  // --- snapshot rest (setelah normalisasi) ---
  scene.updateMatrixWorld(true);
  const REST = {}; // quat lokal rest semua bone mixamorig (untuk reset tiap frame)
  const REST_POS = {};
  model.traverse(c => {
    if (c.isBone && /mixamorig/i.test(c.name)) {
      REST[c.name] = c.quaternion.clone();
      REST_POS[c.name] = c.position.clone();
    }
  });
  const rootBone = bone('hips');
  const hipsRestY = rootBone ? rootBone.position.y : 0;
  const chestRest = bone('spine2');
  // jangkar world rest (untuk debug GUI bila perlu)
  const wp = (b, out = new THREE.Vector3()) => (b ? b.getWorldPosition(out) : out.set(0, 0, 0));

  // target kamera: tengah badan
  const hipsW = wp(rootBone, new THREE.Vector3());
  targetRef = new THREE.Vector3(hipsW.x, hipsW.y + 0.18, hipsW.z);
  controls.target.copy(targetRef);
  applyCamPreset();

  // --- helper audio ---
  function energyAt(t) {
    if (!energy.length) return 0.5;
    let lo = 0, hi = energy.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (energy[m].t < t) lo = m + 1; else hi = m; }
    return energy[Math.min(lo, energy.length - 1)].v;
  }
  function prevBeat(t) { let last = -1; for (const b of beats) { if (b <= t) last = b; else break; } return last; }
  function sectionAt(t) { return sections.find(s => t >= s.start && t < s.end) || sections[sections.length - 1] || { name: 'verse' }; }
  function sectionMul(t) {
    const n = sectionAt(t).name || '';
    return n.includes('chorus') ? 1.65 : n.includes('quiet') || n.includes('intro') ? 0.45 : 1.0;
  }
  // fase strum: denyut mengikuti onset terdekat (pick attack), fallback beat
  function strumPhase(t) {
    let last = -1;
    for (const o of onsets) { if (o <= t) last = o; else break; }
    if (last < 0) last = prevBeat(t);
    if (last < 0) return 1;
    const period = Math.max(0.08, Math.min(beatLen, t - last + beatLen)); // hindari div0
    return clamp01((t - last) / Math.max(0.12, beatLen));
  }

  // --- kurva headbang per-beat: puncak (turun cepat) tepat di beat/downbeat ---
  // Dihitung analitis dari waktu: pitch(t) = A * env(phaseBeat), phaseBeat = frac((t - beatStart)/beatLen)
  function headbangPitch(t) {
    const pb = prevBeat(t);
    if (pb < 0) return 0;
    const ph = clamp01((t - pb) / beatLen); // 0 di beat, 1 di beat berikut
    // turun cepat (0..0.18), naik pelan mengikuti sisa beat
    const down = smoothstep(0, 0.16, ph);
    const up = smoothstep(0.16, 1.0, ph);
    const curve = down * (1 - up) + (ph < 0.16 ? down : 1 - up * 0.85);
    const isDown = downbeats.some(d => Math.abs(d - pb) < 0.06);
    const amp = params.headbang * (isDown ? 1.25 : 1.0) * sectionMul(t) * (0.35 + energyAt(t) * 0.85);
    const variation = 0.85 + 0.3 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1.7);
    return Math.max(0, curve) * 0.30 * amp * variation;
  }

  // jari: curl prosedural terbatas (fretting kiri rapat, picking kanan longgar berdenyut)
  function applyFingers(t, strum) {
    const fretCurl = 0.75 + 0.2 * Math.sin(t * 0.6);
    const pickCurl = 0.35 + 0.3 * strum;
    const setCurl = (side, baseName, curl, thumbExtra = 0) => {
      for (const f of FINGERS) {
        const c = f === 'Thumb' ? curl * 0.5 + thumbExtra : curl;
        for (let j = 1; j <= 3; j++) {
          const b = findBone(boneMap, `${side}Hand${f}${j}`);
          if (!b) continue;
          const rest = REST[b.name]; if (!rest) continue;
          const bend = Math.min(1.15, c * (j === 1 ? 0.55 : j === 2 ? 0.45 : 0.35));
          const dq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bend);
          // rotasi lokal tambahan di atas rest (sumbu X lokal campuran jari Mixamo; dibatasi aman)
          b.quaternion.copy(rest).multiply(dq);
        }
      }
    };
    setCurl('Left', 'LeftHand', fretCurl, 0.1);
    setCurl('Right', 'RightHand', pickCurl, 0.05);
  }

  // --- posisi gitar dari bone chest nyata ---
  const _chestW = new THREE.Vector3(), _hipsW = new THREE.Vector3(), _neckW = new THREE.Vector3();
  const _strumW = new THREE.Vector3(), _grabW = new THREE.Vector3();
  const _q = new THREE.Quaternion(), _e = new THREE.Euler();
  function placeGuitar(t) {
    wp(chestRest, _chestW); wp(rootBone, _hipsW);
    // origin gitar (tengah body) di depan pinggang-dada: di bawah chest ~0.30m, maju +Z dari sumbu badan
    const base = new THREE.Vector3(
      _chestW.x + params.gOffX + 0.06,
      _chestW.y - 0.30 + params.gOffY,
      _chestW.z + 0.17 + params.gOffZ,
    );
    guitar.position.copy(base);
    // Orientasi: face (+Z lokal) menghadap penonton (+Z world) dengan tilt atas ke belakang;
    // pemain right-handed menghadap +Z => kiri pemain = +X world. Neck menunjuk ke kiri pemain
    // => +X world & naik. Euler XYZ urutan ZYX dipakai implisit three (urutan default 'XYZ' pada
    // Object3D.rotation adalah XYZ; untuk efek miring yang diinginkan, rotZ memutar bidang XY).
    // Nilai di bawah di-kalibrasi dari screenshot (lihat docs/verification) & dapat di-fine-tune di GUI.
    guitar.rotation.set(-0.30 + params.gRotX, 0.06 + params.gRotY, -0.86 + params.gRotZ);
    guitar.scale.setScalar(params.gScale);
    guitar.updateMatrixWorld(true);
  }

  // target tangan
  const leftTarget = new THREE.Vector3(), rightTarget = new THREE.Vector3();
  const poleL = new THREE.Vector3(-0.85, -0.45, -0.35); // siku kiri keluar-kiri-bawah-belakang
  const poleR = new THREE.Vector3(0.85, -0.55, -0.30);
  let ikStats = { L: null, R: null };
  function solveArms(t, strumPulse) {
    // chord bergeser tiap ~2 bar mengikuti downbeats (deterministik, halus)
    const barIdx = Math.floor(t / (beatLen * 4));
    const chord = CHORDS[Math.abs(barIdx) % CHORDS.length];
    const u = chord.u;
    const grabLocal = guitar.userData.neckGrabLow.clone().lerp(guitar.userData.neckGrab, (u - 0.35) / 0.55);
    grabLocal.y = lerp(guitar.userData.neckGrabLow.y, guitar.userData.neckGrab.y, clamp01((u - 0.35) / 0.55));
    leftTarget.copy(grabLocal); guitar.localToWorld(leftTarget);
    // tangan kanan: di atas strum zone + gerak naik-turun kecil mengikuti strum pulse
    rightTarget.copy(guitar.userData.strumZone);
    rightTarget.y += strumPulse * 0.035;
    rightTarget.x += Math.sin(t * 2.1) * 0.008;
    guitar.localToWorld(rightTarget);

    const lArm = bone('lArm'), lFore = bone('lFore'), lHand = bone('lHand');
    const rArm = bone('rArm'), rFore = bone('rFore'), rHand = bone('rHand');
    if (lArm && lFore && lHand) ikStats.L = solveTwoBoneIK(lArm, lFore, lHand, leftTarget, poleL);
    if (rArm && rFore && rHand) ikStats.R = solveTwoBoneIK(rArm, rFore, rHand, rightTarget, poleR);
    model.updateMatrixWorld(true);
  }

  function applyBodyPose(t) {
    // reset semua bone mixamorig ke rest dulu (hindari akumulasi)
    for (const name in REST) {
      const b = boneMap[name]; if (!b) continue;
      b.quaternion.copy(REST[name]);
      b.position.copy(REST_POS[name]);
    }
    if (rootBone) rootBone.position.y = hipsRestY;

    const ph = strumPhase(t);
    const strumPulse = Math.exp(-ph * 6); // memuncak tepat setelah onset/beat
    const eV = energyAt(t);
    const pNow = prevBeat(t);
    const beatPh = pNow < 0 ? 1 : clamp01((t - pNow) / beatLen);

    // --- lower body: stance ---
    if (params.stance > 0) {
      const m = params.stance;
      const setAdd = (keyName, eulerAdd) => {
        const b = bone(keyName); if (!b) return;
        const rest = REST[b.name]; if (!rest) return;
        _q.setFromEuler(_e.set(eulerAdd.x * m, eulerAdd.y * m, eulerAdd.z * m));
        b.quaternion.copy(rest).multiply(_q);
      };
      // lutut sedikit menekuk (leg X), kaki selebar bahu (upleg Z), tap kaki kanan di beat
      setAdd('lUpLeg', new THREE.Euler(0.05, 0, 0.09));
      setAdd('rUpLeg', new THREE.Euler(0.05, 0, -0.09));
      setAdd('lLeg', new THREE.Euler(-0.12, 0, 0));
      setAdd('rLeg', new THREE.Euler(-0.12, 0, 0));
      const tap = Math.exp(-beatPh * 7) * 0.16;
      const rFoot = bone('rFoot');
      if (rFoot && REST[rFoot.name]) {
        _q.setFromEuler(_e.set(-tap, 0, 0));
        rFoot.quaternion.copy(REST[rFoot.name]).multiply(_q);
      }
      // berat badan bergeser pelan kiri-kanan lewat hips position.x kecil (di world lokal rig: sumbu x sebelum rotasi rigRoot)
      if (rootBone) {
        rootBone.position.x = REST_POS[rootBone.name].x + Math.sin(t * 0.55) * 0.008 * m;
        rootBone.position.y = hipsRestY - Math.exp(-beatPh * 6) * 0.012 * (0.4 + eV) * m - Math.abs(Math.sin(t * 1.3)) * 0.003 * m;
      }
    }

    // --- torso + headbang additive ---
    // Tanda terverifikasi via screenshot: pitch POSITIF di sumbu X lokal rantai spine Mixamo ini
    // = menunduk ke depan (wajah ke dada/gitar); negatif = menengadah (salah, dibuang).
    const pitch = headbangPitch(t);
    const swayZ = Math.sin(t * 0.8) * 0.02 * params.headbang * sectionMul(t);
    const swayY = Math.sin(t * 0.43 + 1.2) * 0.015 * params.headbang;
    const addTorso = (keyName, pitchShare) => {
      const b = bone(keyName); if (!b || !REST[b.name]) return;
      _q.setFromEuler(_e.set(pitch * pitchShare, swayY * pitchShare, swayZ * pitchShare));
      b.quaternion.copy(REST[b.name]).multiply(_q);
    };
    addTorso('spine', 0.10);
    addTorso('spine1', 0.08);
    addTorso('spine2', 0.14);
    addTorso('neck', 0.45);
    addTorso('head', 0.70); // total akumulasi pitch di kepala ~pitch penuh (dibagi rantai)
    // bahu sedikit ikut torso (hindari lengan tertinggal dari chest saat pitch)
    addTorso('lShoulder', 0.10);
    addTorso('rShoulder', 0.10);

    // beat dot
    beatMat.opacity = params.showBeat ? Math.exp(-beatPh * 9) * 0.95 : 0;

    return { strumPulse, energy: eV };
  }

  let animTime = 0;
  const clock = new THREE.Clock(false);
  function animate() {
    requestAnimationFrame(animate);
    if (params.playing && !audio.paused) clock.start?.();
    animTime = params.timeOverride >= 0
      ? params.timeOverride
      : (audio ? Math.max(0, audio.currentTime + params.audioOffsetMs / 1000) : 0);
    if (audio) audio.loop = params.loop;

    const ctx = applyBodyPose(animTime);
    model.updateMatrixWorld(true);
    placeGuitar(animTime);
    solveArms(animTime, ctx.strumPulse * params.strumAmt);
    applyFingers(animTime, ctx.strumPulse);
    model.updateMatrixWorld(true);
    // gitar ikut sedikit bounce torso (strap): geser mengikuti chest delta sudah lewat posisi chest; tambahkan ayunan kecil
    guitar.position.y += Math.sin(animTime * 1.7) * 0.0025;
    guitar.updateMatrixWorld(true);

    // amp di lantai, samping-belakang kanan karakter, menghadap penonton (+Z) miring ke karakter
    amp.position.set(params.ampX, 0, params.ampZ);
    amp.rotation.set(0, params.ampRotY, 0);
    amp.updateMatrixWorld(true);
    // kabel jack -> input
    const jackW = guitar.localToWorld(guitar.userData.jackLocal.clone());
    const inW = amp.localToWorld(amp.userData.inputLocal.clone());
    updateCable(cable, jackW, inW);

    // strap bahu -> gitar (pita melengkung di atas bahu kiri pemain)
    {
      const sh = bone('lShoulder');
      if (sh) {
        const a = sh.getWorldPosition(new THREE.Vector3()); a.y += 0.03; a.z -= 0.02;
        const b = guitar.localToWorld(guitar.userData.strapTopLocal.clone());
        const mid = a.clone().lerp(b, 0.5); mid.y += 0.07; mid.z -= 0.03;
        const curve = new THREE.CatmullRomCurve3([a, mid, b]);
        strapMesh.geometry.dispose();
        strapMesh.geometry = new THREE.TubeGeometry(curve, 16, 0.016, 6, false);
      }
    }

    helper.visible = params.showSkeleton;
    window.__rigitar.ik = ikStats;
    window.__rigitar.boneWorld = (suffix) => { const b = findBone(boneMap, suffix); return b ? b.getWorldPosition(new THREE.Vector3()).toArray() : null; };
    window.__rigitar.boneQuatWorld = (suffix) => { const b = findBone(boneMap, suffix); if (!b) return null; const q = new THREE.Quaternion(); b.getWorldQuaternion(q); return [q.x, q.y, q.z, q.w]; };
    window.__rigitar.boneMapRef = boneMap;
    window.__rigitar.guitarWorld = () => guitar.getWorldPosition(new THREE.Vector3()).toArray();
    window.__rigitar.targets = () => ({ left: leftTarget.toArray(), right: rightTarget.toArray() });

    controls.update();
    renderer.render(scene, camera);
  }
  // expose untuk verifikasi sebelum first frame selesai load
  window.__rigitar.setCamera = (name) => { params.camView = name; applyCamPreset(); };
  animate();
  console.log('[guitar] v2 siap. bpm', bpm, 'beats', beats.length, 'sections', sections.length);
}

boot().catch(e => {
  console.error(e);
  const el = document.getElementById('playBtn');
  if (el) el.textContent = 'Gagal memuat: ' + e.message;
});
