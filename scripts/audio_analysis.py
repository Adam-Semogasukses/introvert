#!/usr/bin/env python3
"""Fase 1: Analisis audio -> public/anim/audio-analysis.json

audio element di browser jadi master clock; file ini hanya data.
Sections dari lonjakan energi RMS (smoothed): intro/verse/chorus-ish.
"""
import json
from pathlib import Path

import numpy as np
import librosa

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'anim' / 'audio-analysis.json'


def main():
    y, sr = librosa.load(str(ROOT / 'assets' / 'song.wav'), sr=22050, mono=True)
    duration = len(y) / sr
    hop = 256
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)

    bpm, beat_frames = librosa.beat.beat_track(
        onset_envelope=onset_env, sr=sr, hop_length=hop, units='frames')
    # beat_track di librosa baru bisa multi-bpm; ambil float pertamanya
    bpm = float(np.atleast_1d(bpm)[0])
    beats = librosa.frames_to_time(np.asarray(beat_frames), sr=sr, hop_length=hop)

    # onset pikiran
    onsets = librosa.onset.onset_detect(
        onset_envelope=onset_env, sr=sr, hop_length=hop, units='time', backtrack=True)

    # energi RMS per 10ms, dinormalisasi 0..1
    frame_rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=hop)[0]
    rms_times = librosa.frames_to_time(np.arange(len(frame_rms)), sr=sr, hop_length=hop)
    rms_norm = (frame_rms / (frame_rms.max() or 1.0)).astype(float)
    energy = [{'t': round(float(t), 3), 'v': round(float(v), 4)}
              for t, v in zip(rms_times[::2], rms_norm[::2])]

    times = np.array([e['t'] for e in energy])
    vals = np.array([e['v'] for e in energy])
    # smooth ~1.5 detik
    k = max(1, int(1.5 / 0.0232))
    sm = np.convolve(vals, np.ones(k) / k, mode='same')
    n_full = (len(sm) // 10) * 10
    e_bins = sm[:n_full].reshape(-1, 10).mean(axis=1) if n_full else sm
    # threshold adaptif per kuartil
    lo, hi = np.percentile(e_bins, [25, 75])
    labels = np.where(e_bins >= hi, 'chorus', np.where(e_bins <= lo, 'intro/quiet', 'verse'))
    # mayoritas bergerak 2.3s untuk menghilangkan label sempit horizontal
    lab_num = np.array([{'intro/quiet': 0, 'verse': 1, 'chorus': 2}[l] for l in labels])
    win = 10
    lab_smooth = np.array([np.bincount(lab_num[max(0, i - win):i + win + 1], minlength=3).argmax()
                           for i in range(len(lab_num))])
    inv = ['intro/quiet', 'verse', 'chorus']
    sections = []
    cur, start = inv[lab_smooth[0]], 0.0
    for i in range(1, len(labels)):
        if inv[lab_smooth[i]] != cur:
            t = float(i * 10 * 0.0232)
            sections.append({'name': cur, 'start': round(start, 2), 'end': round(t, 2)})
            cur, start = inv[lab_smooth[i]], t
    sections.append({'name': str(cur), 'start': round(start, 2), 'end': round(duration, 2)})
    # label per bin -> gabung potongan pendek ke tetangga terpanjang
    merged = []
    for s in sections:
        if merged and s['end'] - s['start'] < 8 and s['name'] == merged[-1]['name']:
            merged[-1]['end'] = s['end']
        else:
            merged.append(dict(s))
    # turunkan label: verse berurutan digabung jadi satu section (hanya chorus dipertahankan)
    vmerged = []
    for s in merged:
        if vmerged and s['name'] == vmerged[-1]['name'] and s['name'] != 'chorus':
            vmerged[-1]['end'] = s['end']
        else:
            vmerged.append(dict(s))
    if len(vmerged) > 1 and vmerged[0]['end'] - vmerged[0]['start'] < 8:
        vmerged[1]['start'] = vmerged[0]['start']
        vmerged.pop(0)
    merged = vmerged
    # chorus-intro/quiet berbatasan langsung digabung bila < 16s (hindari label strip horizontal)
    vmerged2 = []
    for s in merged:
        if (vmerged2 and s['name'] == vmerged2[-1]['name']):
            vmerged2[-1]['end'] = s['end']
        else:
            vmerged2.append(dict(s))
    merged = vmerged2
    merged = vmerged
    changed = True
    while changed and len(merged) > 1:
        changed = False
        for i, s in enumerate(merged):
            if s['end'] - s['start'] < 8:
                if i > 0:
                    merged[i - 1]['end'] = s['end']
                else:
                    merged[i + 1]['start'] = s['start']
                merged.pop(i)
                changed = True
                break

    data = {
        'bpm': round(bpm, 2),
        'duration': round(duration, 3),
        'beats': [round(float(b), 3) for b in beats],
        'downbeats': [round(float(b), 3) for b in beats[::4]],
        'onsets': [round(float(o), 3) for o in onsets],
        'energy': energy,
        'sections': merged,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data), encoding='utf-8')
    print(f"BPM={data['bpm']} dur={duration:.2f}s beats={len(beats)} "
          f"onsets={len(onsets)} sections={len(merged)} -> {OUT}")
    for s in merged:
        print(f"  {s['name']:11} {s['start']:7.2f} - {s['end']:7.2f}")


if __name__ == '__main__':
    main()
