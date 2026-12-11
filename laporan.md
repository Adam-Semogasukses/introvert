# Laporan — Rigitar: karakter berdiri main gitar (rebuild v2)

Mulai kerja: 2026-12-11 22:35:11 SEAST · Deadline: 06:00 · Log lengkap: `docs/worklog.md`

## 1. Apa yang salah di `rec1.mp4` dan akar masalahnya

Dari contact sheet + crop `docs/verification/rec1-crop-*.jpg`:

1. **Dua badan bertumpuk.** `Pria.glb` berisi DUA mesh skinned: rig Tripo (`Bone`, `Bone.001`, …)
   dan rig Mixamo (65 bone). Kode lama men-traverse semua bone dan menampilkan semua mesh,
   jadi satu karakter "hantu" menghadap depan (Tripo, statis) dan satu lagi menghadap samping
   dengan pose rusak (Mixamo yang di-retarget). SkeletonHelper menggambar keduanya.
2. **Nama bone berbeda dari asumsi.** Di browser, bone Mixamo bernama `mixamorigHips`
   (TANPA titik dua — titik dua hilang saat export), bukan `mixamorig:Hips`. Lookup lama gagal
   sebagian, sisanya jatuh ke fallback yang salah.
3. **Gitar bukan model.** Gitar lama adalah `BoxGeometry` tipis dengan tekstur `gitar.jpg`,
   diputar `rotation.z = PI/2 - 0.42` sehingga berdiri vertikal seperti papan di kiri karakter,
   jauh dari badan. Target IK (`neckTarget`, `bodyTarget`) berada di luar jangkauan lengan
   (jarak bahu→target 1.25–1.5 m vs reach total 0.36 m) → tangan tidak pernah menyentuh gitar.
4. **Amp bukan model.** Kotak hitam + plane JPG single-sided; dari sudut belakang/samping
   panelnya hilang dan hanya tersisa kotak hitam yang menembus garis pandang.
5. **Retarget video merusak pose.** Quaternion hasil bake dipakai sebagai rotasi absolut
   (rest quaternion diabaikan, frame MediaPipe y-down/z-out dicampur). Terukur:
   lonjakan rotasi antar-frame 164.6° (Spine), ~179° (LeftArm/RightArm/Head) — lengan dan
   torso terpelintir di semua frame yang ditonton.
6. **Orientasi menyesatkan.** Model sub(center) tanpa normalisasi yaw membuat karakter
   tampak "menghadap kanan" terhadap kamera default; sebenarnya rest pose menghadap +X lokal.

## 2. Apa yang dibuat / diubah (file per file)

| File | Perubahan |
|---|---|
| `src/guitar.js` | **Baru.** `buildGuitar()`: body Stratocaster via `ExtrudeGeometry` dari `Shape` bezier (bukan kotak), pickguard, neck + fretboard + 21 fret (jarak skala 2^(n/12)) + dot inlay, nut, headstock 6-in-line + 6 tuner (post+button), 3 single-coil pickup + pole piece, bridge chrome, 3 knob, selector, jack plate, 6 senar `TubeGeometry`, strap segmen + strap button. `buildAmp()`: cabinet tolex, trim, grille (puluhan strip horizontal geometri asli, bukan tekstur), backing gelap, panel kontrol + input jack + 7 knob + tanda + lampu pilot menyala, handle torus, 4 kaki. `makeCableMesh`/`updateCable`: kabel jack→input dengan titik lantai `y≥radius` (tidak menembus tanah). **Tidak ada satu pun tekstur JPG yang dipakai** — `gitar.jpg`/`amp.jpg` hanya acuan bentuk saat menulis kode. |
| `src/ik.js` | **Baru (tulis ulang).** Two-bone IK analitis: posisi siku ideal dari law of cosines + arah pole, putar shoulder dengan delta world (`local = parentWorld⁻¹ · delta · worldLama`), lalu elbow; clamp reach `[|L1−L2|, L1+L2]·0.999`; aman terhadap rest quaternion Mixamo arbitrary. |
| `src/guitarScene.js` | **Baru (tulis ulang penuh).** Sembunyikan mesh non-Mixamo (satu badan saja); pencarian bone toleran `mixamorig:`/tanpa `:`; normalisasi rig (yaw −90° → hadap +Z kamera, skala ke 1.72 m dari bbox mesh Mixamo saja, kaki di y=0); gitar dijangkar dari bone `Spine2` dunia nyata (offset maju +Z 0.17 m, turun 0.30 m) dengan fine-tune GUI; strap visual bahu→gitar tiap frame; IK tangan kiri ke neck (pola 4 chord bergeser per bar) dan kanan ke strum zone + denyut onset; jari curl prosedural terbatas per sendi; stance (kaki selebar bahu dari rotasi upleg, lutut tekuk, tap kanan di beat — semua sebagai delta di atas rest); headbang additive spine/neck/head dengan puncak tepat di beat/downbeat × energi × section (chorus 1.65×, quiet 0.45×) + variasi sinus; audio = master clock (`audio.currentTime` + offset GUI), tombol Play, beat dot; preset kamera front/side/3-4/top; `timeOverride` untuk screenshot deterministik. **Layer video lama dihapus total** (keputusan: procedural bersih > akurat-jitter, sesuai instruksi "Natural > akurat"). |
| `index.html` | Tombol Play + hint; memuat `src/guitarScene.js`. Mode lama (RigController 1–5) tidak lagi dipakai di halaman ini. |
| `scripts/verify/*.mjs` | Driver CDP minimal (WebSocket Node bawaan, tanpa package), probe rig, screenshot deterministik, cek numerik. |
| `docs/bones.md`, `docs/rest-bone-axes.json`, `docs/worklog.md` | Hierarki bone (65 Mixamo), pengukuran rest pose dari browser headless (posisi + arah tulang world semua bone), log bertimestamp. |
| `public/anim/audio-analysis.json` | Sudah benar sejak sesi sebelumnya (BPM 132.51, 446 beat, 112 downbeat, 711 onset, energi RMS, 10 section) — dipakai apa adanya, tidak dibuat ulang. |
| `docs/verification/` | Contact sheet + 4 crop rec1, screenshot iterasi v2, 7 screenshot final. |
| `.gitignore` | Larang `*.mp4/*.wav/*.fbx`, cache verifikasi; `Pria.glb` (130 MB, sudah ter-track dari commit awal) tidak di-commit ulang perubahannya. |

Keputusan ambigu (dipilih yang paling masuk akal):
- **Pemain right-handed** (dari frame referensi sesi sebelumnya: tangan kiri di neck).
  Neck gitar menunjuk ke kiri pemain (+X world setelah normalisasi) dan naik.
- **Video-layer dibuang.** Retarget lama terukur meloncat 165–180°/frame; memperbaikinya butuh
  penulisan ulang retarget + rest-axes penuh yang risikonya tinggi dibanding animasi prosedural
  berbasis beat yang bersih. Data landmarks tetap disimpan (`public/anim/video-landmarks.json`,
  tidak di-commit karena besar) bila kelak ingin retarget ulang yang benar.
- **Remote git diubah ke `introvert.git`** sesuai instruksi (sebelumnya repo menunjuk `model.git`).
  Commit lokal pertama sempat terhalang classifier auto-mode (error provider, lihat §4).

## 3. Hasil verifikasi

Metode: Chrome headless + CDP (`scripts/verify/`), screenshot pada t=2/8/20/80/140 s dan
puncak beat, sudut front/side/three-quarter, tiap screenshot dilihat dan dicek manual.

Numerik (langkah 0.25 s, 7920 sampel bone terlacak):
- **NaN: 0.**
- Lonjakan rotasi maks: **37.14° per langkah 0.25 s** (Head @158.75 s, momen downbeat headbang —
  gerakan cepat yang disengaja, bukan glitch; bandingkan 165–180° pada versi lama).
- Error IK: kiri 0.000 m (selalu tercapai), kanan maks **0.042 m** (saat reach penuh di chorus).

Checklist per screenshot final (`final-*.png`): gitar dipegang ✔ · tangan kiri di neck,
kanan di atas pickup/bridge ✔ · amp di lantai samping karakter menghadap penonton, tidak
menembus kaki ✔ · tidak ada bone terpelintir/bengkok terlihat ✔ · tidak ada tembus mesh parah
(strap/kabel menempel wajar) ✔ · kepala tidak menabrak neck ✔ · model utuh dalam frame ✔.

Bukti: `docs/verification/final-intro-front.png`, `final-verse-front.png`, `final-chorus-front.png`,
`final-chorus-side.png`, `final-chorus-tq.png`, `final-late-front.png`, `final-beatpeak.png`
(+ `rec1-contact-sheet.jpg`, `rec1-crop-a..d.jpg` untuk diagnosis).

Masalah yang masih tersisa (didokumentasikan apa adanya):
- Error IK kanan sampai 4 cm pada posisi reach ekstrem chorus → pergelangan kanan kadang
  meleset sedikit dari zona strum. Dapat diperbaiki dengan menggeser `strumZone` lebih dekat
  ke badan atau skala gitar sedikit lebih kecil.
- Jari tangan kiri terlihat "mencengkeram" lebih longgar dari pemain asli (curl prosedural
  generik, bukan akurasi chord per-fret).
- `updateCable` membuat ulang `TubeGeometry` tiap frame (cukup untuk 1 kabel; akan boros
  bila ditambah kabel lain).
- Headbang pada downbeat chorus besar (1.65×) — bila terasa berlebihan, turunkan slider
  "Intensitas headbang" di GUI.

## 4. Git

- Commit: `feat: karakter berdiri main gitar 3D prosedural + IK + headbang sinkron audio`
  (55 file; tidak ada file >100 MB — `Pria.glb`/`song.wav`/`rec1.mp4` tidak ikut).
- Remote: `origin → https://github.com/Adam-Semogasukses/introvert.git` — **push berhasil**
  (`* [new branch] main -> main`, branch terlacak `origin/main`).
- Catatan proses: percobaan commit pertama terhalang classifier auto-mode yang error di sisi
  provider (bukan kesalahan kode). Push pertama ditolak GitHub karena `Pria.glb` 129 MB
  ter-track sejak commit lama "tes" — diselesaikan dengan root-commit baru tanpa file besar
  itu (file tetap ada di disk, masuk `.gitignore`), lalu push lolos.

## 5. Cara menjalankan

```bash
python -m http.server 8080
# buka http://localhost:8080/index.html lalu klik ▶ Main Gitar
```

Pipeline bila ganti lagu/video: ekstrak audio → `python scripts/audio_analysis.py`
→ sesuaikan `bpm/beats` di `public/anim/audio-analysis.json` (scene membaca file ini saat load).
Debug rig: buka `debug.html`.

## 6. Saran langkah berikutnya

1. Ganti gitar prosedural dengan GLB gitar asli (tinggal taruh sebagai child grup yang sama,
   samakan landmark `neckGrab`/`strumZone`/`jackLocal` di `src/guitar.js`).
2. Tuning posisi gitar/amp lewat slider GUI (sudah tersedia), lalu bekukan nilai akhirnya sebagai default.
3. Bila ingin akurasi video: tulis ulang retarget dari landmarks yang sudah tersimpan dengan
   rest-quaternion yang benar (`docs/rest-bone-axes.json` sudah terukur) — jangan pakai bake lama.
4. Optimalkan `Pria.glb` (>100 MB) dengan gltf-transform untuk loading lebih cepat.
