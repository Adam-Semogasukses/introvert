# Rigitar — animasi karakter main gitar dari video referensi

Karakter Mixamo (`Pria.glb`) berdiri memainkan gitar mengikuti `reference/song.mp4`,
sinkron dengan audio (audio element = master clock). Tangan di-IK ke gitar placeholder
(plate dari `assets/gitar.jpg`, amp dari `assets/amp.jpg`, kabel jack→input amp).

## Menjalankan
```bash
python -m http.server 8080
```
Buka `http://localhost:8080/index.html`, klik **▶ Main Gitar** (autoplay audio diblok browser).

## Pipeline (ganti lagu/video)
```bash
# Fase 0: info + audio + frame (ffmpeg dari imageio-ffmpeg)
python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
# ekstrak audio -> assets/song.wav|mp3|ogg

# Fase 1: BPM/beat/onset/energy/sections
python scripts/audio_analysis.py          # -> public/anim/audio-analysis.json

# Fase 2: MediaPipe Pose+Hands per frame (semua frame, ~8 mnt utk 3 mnt video)
python scripts/extract_motion.py          # -> public/anim/video-landmarks.json
# tambah --mirror bila video mirror; model .task diunduh otomatis ke scripts/models/

# Rest axes untuk retarget akurat: buka debug.html sekali, file rest-bone-axes.json
# terunduh otomatis -> pindahkan ke docs/rest-bone-axes.json, lalu:
python scripts/retarget.py                # -> public/anim/guitar-upper.json (Fase 3)

# Fase 4-5 sudah di browser: src/guitarScene.js, src/guitar.js, src/ik.js
```

## Struktur
- `scripts/audio_analysis.py` — Fase 1 (librosa)
- `scripts/extract_motion.py` — Fase 2 (MediaPipe Tasks API)
- `scripts/retarget.py` — Fase 3 (direction-based bake, 30fps quaternion + finger curl)
- `src/guitarScene.js` — Fase 4 (stance + headbang prosedural di atas layer video) & 5 (sinkron, GUI)
- `src/guitar.js` — placeholder gitar/amp/kabel; `src/ik.js` — two-bone IK

Catatan: tanpa `docs/rest-bone-axes.json`, retarget memakai arah tulang Mixamo generik —
jalankan debug.html sekali untuk presisi penuh.
