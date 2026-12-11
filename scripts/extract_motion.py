#!/usr/bin/env python3
"""Fase 2: Ekstraksi MediaPipe Tasks (PoseLandmarker + HandLandmarker) -> public/anim/video-landmarks.json

Upper body only. Model .task diunduh ke scripts/models/ bila belum ada.
Smoothing: Savitzky-Golay + interpolasi frame hilang.
Mirror: --mirror menukar L/R (pose + hands).
"""
import argparse
import json
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from scipy.signal import savgol_filter

from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import mediapipe as mp

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'anim' / 'video-landmarks.json'
MODELS = Path(__file__).resolve().parent / 'models'

POSE_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task'
HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

IDX = {'nose': 0, 'lefteye': 2, 'righteye': 5, 'leftear': 7, 'rightear': 8,
       'lsh': 11, 'rsh': 12, 'lel': 13, 'rel': 14, 'lwr': 15, 'rwr': 16,
       'lh': 17, 'rh': 18, 'lhip': 23, 'rhip': 24}
POSE_KEYS = ['lsh', 'rsh', 'lel', 'rel', 'lwr', 'rwr', 'lh', 'rh', 'nose', 'lefteye', 'righteye', 'lhip', 'rhip']


def ensure_model(url, name):
    MODELS.mkdir(parents=True, exist_ok=True)
    p = MODELS / name
    if not p.exists():
        print(f"Downloading {name} ...")
        urllib.request.urlretrieve(url, p)
    return str(p)


def interp_gaps(arr):
    out = arr.copy()
    n = len(arr)
    if n == 0:
        return out
    idx = np.arange(n)
    for d in range(arr.shape[1]):
        col = out[:, d]
        valid = ~np.isnan(col)
        if valid.sum() < 2:
            continue
        out[:, d] = np.interp(idx, idx[valid], col[valid])
    return out


def smooth_arr(arr, win=7):
    if len(arr) < win or len(arr) < 3:
        return arr
    return savgol_filter(arr, win, polyorder=2, axis=0)


def make_pose_landmarker():
    opts = vision.PoseLandmarkerOptions(
        base_options=python.BaseOptions(model_asset_path=ensure_model(POSE_URL, 'pose_landmarker_full.task')),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    return vision.PoseLandmarker.create_from_options(opts)


def make_hand_landmarker():
    opts = vision.HandLandmarkerOptions(
        base_options=python.BaseOptions(model_asset_path=ensure_model(HAND_URL, 'hand_landmarker.task')),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
        min_hand_detection_confidence=0.5,
        min_hand_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    return vision.HandLandmarker.create_from_options(opts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mirror', action='store_true')
    ap.add_argument('--max-frames', type=int, default=0)
    args = ap.parse_args()

    cap = cv2.VideoCapture(str(ROOT / 'reference' / 'song.mp4'))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    if args.max_frames:
        total = min(total, args.max_frames)
    print(f"frames={total} fps={fps}")

    pose_lm = make_pose_landmarker()
    hand_lm = make_hand_landmarker()

    pose_buf = []
    handL_buf, handR_buf = [], []
    fi = 0
    while fi < total:
        ok, frame = cap.read()
        if not ok:
            break
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        stamp = int(fi * 1000 / fps)
        img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

        rec = {'t': round(fi / fps, 3), 'pose': None}
        pr = pose_lm.detect_for_video(img, stamp)
        if pr.pose_world_landmarks:
            wl = pr.pose_world_landmarks[0]
            rec['pose'] = {k: [round(float(wl[IDX[k]].x), 4), round(float(wl[IDX[k]].y), 4),
                               round(float(wl[IDX[k]].z), 4)] for k in POSE_KEYS}
            pl = pr.pose_landmarks[0]
            rec['pose_vis'] = {k: round(float(pl[IDX[k]].visibility), 3) for k in POSE_KEYS}
        pose_buf.append(rec)

        hr = hand_lm.detect_for_video(img, stamp)
        Lh = Rh = None
        if hr.hand_world_landmarks:
            for lm, hd in zip(hr.hand_world_landmarks, hr.handedness):
                label = hd[0].category_name  # 'Left' / 'Right' (tangan subjek)
                pts = [[round(float(p.x), 4), round(float(p.y), 4), round(float(p.z), 4)] for p in lm]
                if label == 'Left':
                    Lh = pts
                else:
                    Rh = pts
        if args.mirror:
            Lh, Rh = Rh, Lh
        handL_buf.append(Lh)
        handR_buf.append(Rh)

        if fi % 600 == 0:
            print(f"  frame {fi}/{total}")
        fi += 1

    cap.release()
    pose_lm.close()
    hand_lm.close()
    print(f"processed {fi} frames")

    n = len(pose_buf)
    if args.mirror:
        swap = {'lsh': 'rsh', 'rsh': 'lsh', 'lel': 'rel', 'rel': 'lel', 'lwr': 'rwr',
                'rwr': 'lwr', 'lh': 'rh', 'rh': 'lh', 'lhip': 'rhip', 'rhip': 'lhip',
                'lefteye': 'righteye', 'righteye': 'lefteye'}
        for rec in pose_buf:
            if rec.get('pose'):
                p = rec['pose']
                rec['pose'] = {k: p.get(swap.get(k, k), p.get(k)) for k in p}
            if rec.get('pose_vis'):
                v = rec['pose_vis']
                rec['pose_vis'] = {k: v.get(swap.get(k, k), v.get(k)) for k in v}

    for k in POSE_KEYS:
        arr = np.full((n, 3), np.nan)
        for i, rec in enumerate(pose_buf):
            if rec.get('pose') and rec['pose'].get(k):
                arr[i] = rec['pose'][k]
        if np.isnan(arr).all():
            continue
        arr = smooth_arr(interp_gaps(arr))
        for i in range(n):
            if pose_buf[i].get('pose') is None:
                pose_buf[i]['pose'] = {}
            pose_buf[i]['pose'][k] = [round(float(v), 4) for v in arr[i]]

    def proc_hands(buf):
        arr = np.full((n, 63), np.nan)
        for i, pts in enumerate(buf):
            if pts:
                arr[i] = np.array(pts).ravel()
        if np.isnan(arr).all():
            return [None] * n
        arr = smooth_arr(interp_gaps(arr))
        return [[round(float(v), 4) for v in arr[i]] for i in range(n)]

    handL_s = proc_hands(handL_buf)
    handR_s = proc_hands(handR_buf)

    for i, rec in enumerate(pose_buf):
        rec['hand_left'] = handL_s[i]
        rec['hand_right'] = handR_s[i]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({'fps': fps, 'mirror': args.mirror, 'frames': pose_buf}), encoding='utf-8')
    detected = sum(1 for f in pose_buf if f.get('pose'))
    print(f"pose terdeteksi {detected}/{n} -> {OUT}")


if __name__ == '__main__':
    main()
