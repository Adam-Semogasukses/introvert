import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Model 3D prosedural: gitar listrik + amp. TIDAK memakai tekstur JPG sama sekali.
// Gambar referensi (assets/gitar.jpg, assets/amp.jpg) hanya dipakai sebagai
// acuan BENTUK/WARNA saat menulis kode ini. Semua mesh adalah geometri asli.
// ---------------------------------------------------------------------------

const M = {
  sunburst: new THREE.MeshStandardMaterial({ color: 0x8a3b16, roughness: 0.42, metalness: 0.08 }),
  sunburstDark: new THREE.MeshStandardMaterial({ color: 0x4a1e08, roughness: 0.5, metalness: 0.05 }),
  pickguard: new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.65, metalness: 0.02 }),
  neckWood: new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.72 }),
  fretboard: new THREE.MeshStandardMaterial({ color: 0x3b2413, roughness: 0.8 }),
  headstock: new THREE.MeshStandardMaterial({ color: 0xd9b98a, roughness: 0.6 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8d8de, roughness: 0.22, metalness: 0.9 }),
  blackPlastic: new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.55, metalness: 0.1 }),
  pickupBlack: new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.45, metalness: 0.25 }),
  string: new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.3, metalness: 0.85 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x191919, roughness: 0.92 }),
  pearl: new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.35, metalness: 0.35 }),
  tolex: new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.94 }),
  grille: new THREE.MeshStandardMaterial({ color: 0x8f8b84, roughness: 0.95 }),
  grilleDark: new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.95 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x101013, roughness: 0.5, metalness: 0.15 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.35, metalness: 0.4 }),
  cable: new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.85 }),
};

function mesh(geo, mat, x = 0, y = 0, z = 0, name = '') {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function box(w, h, d, mat, x, y, z, name) { return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, name); }
function cyl(rt, rb, h, mat, x, y, z, name, seg = 20) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, name);
}

// Kontur body Stratocaster-ish dari Shape (sumbu lokal: Y sepanjang gitar, X lebar, Z tebal).
// Origin di tengah body. Kaki-kaki landmark env di GUI memakai frame ini.
function stratBodyShape() {
  const s = new THREE.Shape();
  // koordinat dalam meter, body lebar 0.325, tinggi 0.46, pusat di (0,0)
  s.moveTo(-0.055, 0.230);
  s.bezierCurveTo(0.030, 0.232, 0.070, 0.205, 0.078, 0.165);   // horn atas kanan (treble side)
  s.bezierCurveTo(0.088, 0.115, 0.135, 0.120, 0.148, 0.070);   // waist kanan
  s.bezierCurveTo(0.160, 0.020, 0.162, -0.060, 0.150, -0.130); // bout bawah kanan
  s.bezierCurveTo(0.140, -0.190, 0.090, -0.228, 0.000, -0.230);
  s.bezierCurveTo(-0.090, -0.228, -0.140, -0.190, -0.150, -0.130);
  s.bezierCurveTo(-0.158, -0.070, -0.150, 0.010, -0.120, 0.060);
  s.bezierCurveTo(-0.100, 0.095, -0.055, 0.110, -0.058, 0.155); // lekuk dalam bass side
  s.bezierCurveTo(-0.060, 0.195, -0.060, 0.220, -0.055, 0.230);
  return s;
}

function pickguardShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.028, 0.205);
  s.bezierCurveTo(0.035, 0.210, 0.075, 0.185, 0.082, 0.130);
  s.bezierCurveTo(0.105, 0.090, 0.120, 0.030, 0.115, -0.040);
  s.bezierCurveTo(0.105, -0.110, 0.060, -0.150, 0.000, -0.152);
  s.bezierCurveTo(-0.070, -0.150, -0.108, -0.100, -0.098, -0.020);
  s.bezierCurveTo(-0.090, 0.050, -0.060, 0.090, -0.045, 0.130);
  s.bezierCurveTo(-0.035, 0.165, -0.030, 0.190, -0.028, 0.205);
  return s;
}

export function buildGuitar() {
  const g = new THREE.Group();
  g.name = 'Guitar';
  // Frame lokal gitar (meter):
  //  +Y = dari body ke headstock (neck), +X = sisi senar rendah/bass (ke kiri pemain),
  //  +Z = keluar dari face (ke penonton). Body center di origin.
  //  Panjang total ~0.975 m (strat). Body: y -0.23..0.23, neck berakhir y=0.63, headstock 0.63..0.80.
  const BODY_T = 0.045;

  // --- body: extrude kontur asli ---
  const bodyGeo = new THREE.ExtrudeGeometry(stratBodyShape(), {
    depth: BODY_T, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 24,
  });
  bodyGeo.translate(0, 0, -BODY_T / 2);
  const body = mesh(bodyGeo, M.sunburst, 0, 0, 0, 'guitarBody');
  g.add(body);

  // pickguard putih (plate tipis mengikuti kontur di atas face)
  const pgGeo = new THREE.ExtrudeGeometry(pickguardShape(), { depth: 0.0025, bevelEnabled: false, curveSegments: 20 });
  const pg = mesh(pgGeo, M.pickguard, 0, 0.005, BODY_T / 2 + 0.009, 'pickguard');
  g.add(pg);

  // --- neck + fretboard ---
  const neckLen = 0.42; // dari body joint (y=0.21) ke nut (y=0.63)
  const neck = box(0.056, neckLen, 0.022, M.neckWood, 0, 0.21 + neckLen / 2, 0.004, 'neck');
  g.add(neck);
  const fb = box(0.056, neckLen + 0.04, 0.006, M.fretboard, 0, 0.21 + neckLen / 2 - 0.01, 0.018, 'fretboard');
  g.add(fb);
  // frets: 21 fret, jarak mengecil ke arah nut (skala 0.86 tiap fret dari bridge)
  const nutY = 0.63, bridgeY = -0.17, scaleLen = nutY - bridgeY;
  for (let i = 1; i <= 21; i++) {
    const d = scaleLen - scaleLen / Math.pow(2, i / 12);
    const y = nutY - d;
    if (y < 0.24) break;
    const w = 0.056 * (1 - (nutY - y) / neckLen * 0.18);
    g.add(box(w, 0.0022, 0.002, M.chrome, 0, y, 0.0225, 'fret'));
  }
  // dot inlay
  [3, 5, 7, 9, 12, 15, 17].forEach((f) => {
    const d = scaleLen - scaleLen / Math.pow(2, f / 12);
    const y = nutY - d - 0.012;
    if (y < 0.25) return;
    const dot = cyl(0.0035, 0.0035, 0.0016, M.pearl, 0, y, 0.0218, 'inlay', 12);
    dot.rotation.x = Math.PI / 2;
    g.add(dot);
  });
  // nut
  g.add(box(0.056, 0.005, 0.008, M.pearl, 0, nutY, 0.02, 'nut'));

  // --- headstock strat (6-in-line) + tuning pegs ---
  const head = new THREE.Group(); head.name = 'headstock'; head.position.set(0.012, nutY, 0.002); head.rotation.z = -0.10;
  const hsShape = new THREE.Shape();
  hsShape.moveTo(-0.028, 0);
  hsShape.lineTo(0.028, 0);
  hsShape.bezierCurveTo(0.034, 0.06, 0.045, 0.12, 0.040, 0.165);
  hsShape.bezierCurveTo(0.036, 0.195, 0.005, 0.205, -0.018, 0.185);
  hsShape.bezierCurveTo(-0.030, 0.120, -0.030, 0.05, -0.028, 0);
  const hsGeo = new THREE.ExtrudeGeometry(hsShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
  hsGeo.translate(0, 0, -0.007);
  head.add(mesh(hsGeo, M.headstock, 0, 0, 0, 'headstockPlate'));
  for (let i = 0; i < 6; i++) {
    const y = 0.028 + i * 0.024;
    const peg = cyl(0.0032, 0.0032, 0.02, M.chrome, 0.004, y, 0.012, 'tunerPost', 10);
    peg.rotation.x = Math.PI / 2;
    head.add(peg);
    const btn = box(0.016, 0.009, 0.005, M.pearl, 0.004, y, -0.016, 'tunerButton');
    btn.rotation.z = 0.5;
    head.add(btn);
  }
  g.add(head);

  // --- pickup x3 (single coil strat), bridge, knob, switch, jack ---
  [-0.135, -0.17].forEach(() => {});
  [[0.105, 'neckPickup'], [0.035, 'middlePickup'], [-0.045, 'bridgePickup']].forEach(([y, name]) => {
    const p = box(0.068, 0.018, 0.010, M.pickupBlack, 0, y, BODY_T / 2 + 0.013, name);
    g.add(p);
    for (let i = 0; i < 6; i++) g.add(cyl(0.0022, 0.0022, 0.004, M.chrome, -0.025 + i * 0.01, y, BODY_T / 2 + 0.020, 'pole', 8));
  });
  const bridge = box(0.082, 0.055, 0.012, M.chrome, 0, -0.125, BODY_T / 2 + 0.012, 'bridge');
  g.add(bridge);
  [[0.085, -0.10], [0.105, -0.145], [0.115, -0.185]].forEach(([x, y], i) => {
    const k = cyl(0.011, 0.013, 0.014, M.pearl, x, y, BODY_T / 2 + 0.014, 'volumeKnob' + i, 18);
    k.rotation.x = Math.PI / 2;
    g.add(k);
  });
  // selector switch tip
  const sw = cyl(0.0022, 0.0022, 0.03, M.chrome, 0.075, -0.03, BODY_T / 2 + 0.02, 'selector', 8);
  sw.rotation.z = 0.5; sw.rotation.x = 0.35;
  g.add(sw);
  // jack plate strat (di face, bawah)
  const jackPlate = box(0.055, 0.09, 0.004, M.chrome, -0.10, -0.16, BODY_T / 2 + 0.011, 'jackPlate');
  jackPlate.rotation.z = 0.35;
  g.add(jackPlate);

  // --- senar: 6 garis tipis dari bridge ke nut/headstock (TubeGeometry kurva) ---
  const stringGroup = new THREE.Group(); stringGroup.name = 'strings';
  for (let i = 0; i < 6; i++) {
    const x = -0.021 + i * 0.0084; // senar rendah (E) di +X? di strat face dilihat pemain: x kecil = treble
    const pts = [
      new THREE.Vector3(x, -0.145, BODY_T / 2 + 0.020),
      new THREE.Vector3(x, 0.10, BODY_T / 2 + 0.019),
      new THREE.Vector3(x * 0.92, nutY - 0.004, 0.026),
      new THREE.Vector3(x * 0.7 + 0.006, nutY + 0.03 + i * 0.024, 0.018),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 20, 0.0009, 5, false);
    stringGroup.add(mesh(geo, M.string, 0, 0, 0, 'string' + i));
  }
  g.add(stringGroup);

  // --- strap: dua segmen dari horn atas & bout bawah (nanti dihubungkan visual ke bahu di scene) ---
  const strapTop = box(0.045, 0.30, 0.004, M.strap, -0.02, 0.36, -0.030, 'strapTop');
  strapTop.rotation.z = 0.25; strapTop.rotation.x = -0.35;
  g.add(strapTop);
  const strapBottom = box(0.045, 0.22, 0.004, M.strap, -0.10, -0.30, -0.030, 'strapBottom');
  strapBottom.rotation.z = -0.35; strapBottom.rotation.x = -0.3;
  g.add(strapBottom);
  // strap buttons
  [[-0.05, 0.225, 0.01], [-0.145, -0.20, 0.01]].forEach(([x, y, z]) => {
    const b = cyl(0.006, 0.008, 0.014, M.chrome, x, y, z, 'strapButton', 12);
    b.rotation.x = Math.PI / 2;
    g.add(b);
  });

  // landmark untuk attach/IK (frame lokal gitar)
  g.userData = {
    neckGrab: new THREE.Vector3(0, 0.50, 0.028),      // tangan kiri di fretboard tengah-atas
    neckGrabLow: new THREE.Vector3(0, 0.36, 0.028),
    strumZone: new THREE.Vector3(0, -0.02, 0.045),    // tangan kanan di atas pickup tengah
    jackLocal: new THREE.Vector3(-0.10, -0.16, BODY_T / 2 + 0.03),
    strapTopLocal: new THREE.Vector3(-0.03, 0.42, -0.045),
    strapBottomLocal: new THREE.Vector3(-0.11, -0.34, -0.045),
    faceNormal: new THREE.Vector3(0, 0, 1),
    neckDir: new THREE.Vector3(0, 1, 0),
  };
  return g;
}

export function buildAmp() {
  const g = new THREE.Group();
  g.name = 'Amp';
  // Frame: origin di lantai tengah bawah cabinet. +Z = depan (grille menghadap penonton), +Y naik.
  const W = 0.60, H = 0.50, D = 0.24;
  const cab = box(W, H, D, M.tolex, 0, H / 2, 0, 'cabinet');
  g.add(cab);
  // bevel trim hitam di sekeliling face
  g.add(box(W + 0.012, 0.02, 0.012, M.blackPlastic, 0, H - 0.01, D / 2 + 0.002, 'trimTop'));
  g.add(box(W + 0.012, 0.02, 0.012, M.blackPlastic, 0, 0.012, D / 2 + 0.002, 'trimBottom'));
  g.add(box(0.02, H, 0.012, M.blackPlastic, -W / 2 - 0.002, H / 2, D / 2 + 0.002, 'trimL'));
  g.add(box(0.02, H, 0.012, M.blackPlastic, W / 2 + 0.002, H / 2, D / 2 + 0.002, 'trimR'));
  // grille cloth: panel dengan strip horizontal tipis (bukan tekstur gambar)
  const grilleAreaH = H - 0.16;
  for (let y = 0.035; y < 0.035 + grilleAreaH; y += 0.008) {
    g.add(box(W - 0.045, 0.0035, 0.004, M.grille, 0, y, D / 2 + 0.004, 'grilleStrip'));
  }
  g.add(box(W - 0.045, grilleAreaH, 0.002, M.grilleDark, 0, 0.035 + grilleAreaH / 2, D / 2 + 0.001, 'grilleBacking'));
  // control panel atas
  g.add(box(W - 0.04, 0.115, 0.006, M.panel, 0, H - 0.082, D / 2 + 0.006, 'controlPanel'));
  // input jack di kiri panel (sudut pandang depan)
  const input = cyl(0.013, 0.013, 0.02, M.chrome, -0.235, H - 0.082, D / 2 + 0.014, 'inputJack', 16);
  input.rotation.x = Math.PI / 2;
  g.add(input);
  const inputHole = cyl(0.007, 0.007, 0.004, M.blackPlastic, -0.235, H - 0.082, D / 2 + 0.023, 'inputHole', 16);
  inputHole.rotation.x = Math.PI / 2;
  g.add(inputHole);
  // knob berderet
  const knobXs = [-0.175, -0.125, -0.075, -0.025, 0.025, 0.075, 0.125];
  knobXs.forEach((x, i) => {
    const k = cyl(0.016, 0.019, 0.022, M.knob, x, H - 0.082, D / 2 + 0.016, 'ampKnob' + i, 20);
    k.rotation.x = Math.PI / 2;
    g.add(k);
    g.add(box(0.003, 0.010, 0.003, M.pearl, x, H - 0.082 + 0.012, D / 2 + 0.026, 'ampKnobMark'));
  });
  // lampu pilot kecil
  const pilot = cyl(0.005, 0.005, 0.006, new THREE.MeshStandardMaterial({ color: 0xff5533, emissive: 0xcc2200, emissiveIntensity: 1.4 }),
    0.21, H - 0.082, D / 2 + 0.012, 'pilotLamp', 12);
  pilot.rotation.x = Math.PI / 2;
  g.add(pilot);
  // handle atas
  const handle = mesh(new THREE.TorusGeometry(0.085, 0.011, 10, 20, Math.PI), M.blackPlastic, 0, H + 0.002, 0, 'handle');
  handle.rotation.z = 0; handle.rotation.y = Math.PI / 2; handle.scale.set(1, 1, 1);
  // Torus setengah di bidang XY: putar agar berdiri di atas cabinet membentang kiri-kanan
  handle.rotation.set(0, 0, 0);
  handle.position.set(0, H, 0);
  g.add(handle);
  // kaki kecil + corner protector
  [[-W / 2 + 0.05, -D / 2 + 0.04], [W / 2 - 0.05, -D / 2 + 0.04], [-W / 2 + 0.05, D / 2 - 0.04], [W / 2 - 0.05, D / 2 - 0.04]].forEach(([x, z]) => {
    g.add(box(0.035, 0.018, 0.035, M.blackPlastic, x, 0.009, z, 'foot'));
  });
  g.userData = {
    inputLocal: new THREE.Vector3(-0.235, H - 0.082, D / 2 + 0.026),
    frontNormal: new THREE.Vector3(0, 0, 1),
    size: new THREE.Vector3(W, H, D),
  };
  return g;
}

export function makeCableMesh() {
  const geo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, -0.5, 0.3), new THREE.Vector3(0.3, -0.8, 0.5)]),
    24, 0.009, 7, false);
  const m = new THREE.Mesh(geo, M.cable);
  m.name = 'GuitarCable';
  m.castShadow = true;
  return m;
}

// Kabel realistis: turun dari jack, menyentuh lantai, melengkung ke input amp.
// Titik lantai dipaksa y>=radius agar tidak menembus tanah.
export function updateCable(meshObj, jackWorld, inputWorld) {
  const r = 0.009;
  const floorY = r + 0.001;
  const p0 = jackWorld.clone();
  const p4 = inputWorld.clone();
  const p1 = p0.clone(); p1.y -= 0.22; p1.z += 0.06;
  const mid = p0.clone().lerp(p4, 0.5);
  const floorA = p0.clone().lerp(p4, 0.30); floorA.y = floorY; floorA.z += 0.10;
  const floorB = p0.clone().lerp(p4, 0.68); floorB.y = floorY; floorB.z += 0.06;
  const p3 = p4.clone(); p3.y = Math.max(floorY + 0.03, p4.y - 0.18); p3.z += 0.05;
  const pts = [p0, p1, floorA, floorB, p3, p4];
  // pastikan semua titik lantai tidak di bawah lantai
  for (let i = 1; i < pts.length - 1; i++) pts[i].y = Math.max(floorY, pts[i].y);
  const curve = new THREE.CatmullRomCurve3(pts);
  meshObj.geometry.dispose();
  meshObj.geometry = new THREE.TubeGeometry(curve, 40, r, 7, false);
}
