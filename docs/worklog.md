# Worklog — Rigitar guitar rebuild

- 2026-12-11 22:35:11 SEAST — mulai. Membaca konteks user terbaru (rec1.mp4 + 4 frame layar),
  file src/guitarScene.js, src/guitar.js, src/ik.js, docs/bones.md.
  Temuan awal: branch=main; remote saat ini model.git (bukan introvert.git yang disebut user);
  Pria.glb tracked 130MB (sudah melanggar batas GitHub — perlu ditangani hati-hati, JANGAN commit ulang);
  assets/rec1.mp4 101MB + assets/song.wav 34MB + reference/song.mp4 54MB untracked (jangan ikut commit).
  Fase berikutnya: audit docs/axes.md + audio-analysis + landmarks JSON, lalu ukur rest pose dari GLB via three.js headless.
2026-12-11 22:52:49 SEAST
- Audit selesai. Akar masalah rec1 (dari crop + kode):
  1) Pria.glb berisi DUA skin/rig bertumpuk: Tripo (Bone*) + Mixamo (mixamorig tanpa ":", 65 bone).
     Kode lama men-traverse semua bone dan SkeletonHelper menggambar keduanya; mesh ikut keduanya -> dua badan.
     Nama bone browser = "mixamorigHips" (TANPA titik dua, titik dua hilang saat export GLTFLoader/Blender).
  2) Gitar lama = plate Box + tekstur JPG (bukan model), diputar rotation.z=PI/2-0.42 -> berdiri vertikal
     seperti papan di kiri karakter, jauh dari badan; neckTarget/bodyTarget di luar jangkauan lengan -> IK gagal.
  3) Amp lama = kotak hitam + plane JPG; front kadang menghadap belakang (single-sided plane).
  4) Retarget lama rusak: jump quaternion maks 165-180 derajat/frame (Spine 164.6, Arm ~179) ->
     lengan/torso terpelintir. Penyebab: quat lokal hasil retarget dipakai sebagai quat absolut + restQuat
     diabaikan + frame MP (y-down,z-out) tidak konsisten.
  5) Karakter tampak "ngadep kanan" karena kamera awal + model position.sub(center) di debug/index lama
     dan gitar vertikal di kiri mengaburkan orientasi; badan sebenarnya menghadap +Z (toe dir x+ dominan? lihat pengukuran).
  Pengukuran rig (debug.html headless, model di-center): hips [0.429,-0.048,0], spine ke atas +Y,
  kepala y=0.22..0.32, kaki y=-0.43, toe y=-0.476 x=0.484 -> karakter model menghadap +X saat rest,
  lengan T-pose ke +/-Z (LeftArm dir ~[0,-0.74,-0.67]). Tinggi total ~0.8 unit (y -0.476..0.322).
  Keputusan: matikan skin Tripo (hidden), animasi PROSEDURAL bersih (video-layer lama dibuang),
  gitar/amp model 3D prosedural penuh, IK dua-bone ditulis ulang dengan restriksi grab (clamp + pole + smoothing didihitung dari data).
2026-12-11 23:12:32 SEAST
- 23:12 model 3D gitar/amp + scene v2 prosedural + IK baru selesai ditulis (belum diverifikasi visual).
2026-12-12 00:23:08 SEAST
- 00:23 verifikasi numerik selesai: 0 NaN (7920 sampel), max jump 37.14deg/0.25s di Head @158.75s (downbeat headbang), IK err maks L=0 R=0.042m. Screenshot final 7 file di docs/verification/final-*.png lolos checklist visual.
2026-12-12 00:36:53 SEAST
- 00:36 commit 0f1a264 dibuat. Push ke introvert.git dicoba (hasil lihat laporan.md).
2026-12-12 00:50:12 SEAST
- 00:50 push BERHASIL ke introvert.git (root commit c4eebd5, tanpa Pria.glb). laporan.md diperbarui. Selesai sebelum deadline 06:00.
