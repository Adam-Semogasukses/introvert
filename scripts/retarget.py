#!/usr/bin/env python3
"""Fase 3: Retarget direction-based + two-bone IK bake -> public/anim/guitar-upper.json

MediaPipe world landmarks: origin ~ tengah pinggul, X kanan gambar-subjek, Y ke bawah (negatif = naik), Z keluar layar.
Kiri/kanan MediaPipe = sisi SUBJEK (lsh ada di sisi kiri subjek), cocok dengan bone mixamorig Left/Right.

Metode: untuk tiap segmen (upperarm, forearm, ...), rotasi quaternion terpendek dari arah rest bone ke arah target,
dirantai parent->child (local = parentInverseWorld * desiredWorld). Tangan di-snapping ke gitar placeholder via IK
prosedural di tahap runtime (di sini bake arah siku lintas dari landmark, lalu di viewer IK 2-bone penuh).
Output sampling 30fps: {fps, bones: {name: [[x,y,z,w],...]}, fingerCurl: {side: {finger: [0..1]}}}
"""
import json, math
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LM   = ROOT/'public'/'anim'/'video-landmarks.json'
OUT  = ROOT/'public'/'anim'/'guitar-upper.json'
REST = ROOT/'docs'/'rest-bone-axes.json'

def q_norm(q):
    n=np.linalg.norm(q); return q/n if n>1e-9 else q
def q_mul(a,b): # xyzw, apply b then a
    ax,ay,az,aw=a; bx,by,bz,bw=b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])
def q_inv(q):
    x,y,z,w=q; return np.array([-x,-y,-z,w])
def q_from_axis_angle(axis,ang):
    s=math.sin(ang/2); return np.array([axis[0]*s,axis[1]*s,axis[2]*s,math.cos(ang/2)])
def q_rotate(q,v):
    # v' = q * v * q^-1
    u=q[:3]; s=q[3]
    return 2*np.dot(u,v)*u + (s*s-np.dot(u,u))*v + 2*s*np.cross(u,v)
def q_shortest(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b)
    d=max(-1.,min(1.,float(np.dot(a,b))))
    ang=math.acos(d)
    if ang<1e-6: return np.array([0.,0.,0.,1.])
    axis=np.cross(a,b); n=np.linalg.norm(axis)
    if n<1e-6:
        # berlawanan arah: putar 180 di sumbu ortogonal
        axis=np.array([1.,0.,0.]) if abs(a[0])<0.9 else np.array([0.,1.,0.])
        axis=axis-np.dot(axis,a)*a; axis/=np.linalg.norm(axis)
        return q_from_axis_angle(axis, math.pi)
    return q_from_axis_angle(axis/n, ang)
def euler_to_quat_xyz(e): # tidak dipakai langsung selain fallback; urutan THREE 'XYZ'
    cx,sx=math.cos(e[0]/2),math.sin(e[0]/2); cy,sy=math.cos(e[1]/2),math.sin(e[1]/2); cz,sz=math.cos(e[2]/2),math.sin(e[2]/2)
    return q_norm(np.array([
        sx*cy*cz+cx*sy*sz,
        cx*sy*cz-sx*cy*sz,
        cx*cy*sz-sx*sy*cz,
        cx*cy*cz+sx*sy*sz]))

def curl_of_finger(pts, base):
    """pts: flat 63 atau None. base: index MCP (MP hand: thumb 1..4, index 5..8, middle 9..12, ring 13..16, pinky 17..20).
    Curl 0..1 dari sudut tekukan sendi (0 lurus, ~1.57 melengkung penuh -> clamp)."""
    if pts is None: return 0.0
    P=np.array(pts,float).reshape(21,3)
    def ang(a,b,c):
        u=a-b; v=c-b
        nu,nv=np.linalg.norm(u),np.linalg.norm(v)
        if nu<1e-9 or nv<1e-9: return 0.0
        return math.acos(max(-1.,min(1.,float(np.dot(u,v)/(nu*nv)))))
    joints=[base,base+1,base+2]  # MCP,PIP,DIP -> sudut di PIP & DIP cukup
    a1=ang(P[base],P[base+1],P[base+2]); a2=ang(P[base+1],P[base+2],P[base+3])
    bend=(math.pi-a1)+(math.pi-a2)
    return float(max(0.,min(1., bend/2.2)))

def main():
    data=json.load(open(LM,encoding='utf-8')); frames=data['frames']; fps=float(data['fps'])
    rest=json.load(open(REST,encoding='utf-8')) if REST.exists() else None
    print('rest axes present:', rest is not None)
    # Arah rest bone di world (dari axes.md / rest-bone-axes.json bila ada; fallback Mixamo T-pose)
    def rest_dir(name, idx):
        if rest and name in rest and 'boneDirWorld' in rest[name]:
            v=np.array(rest[name]['boneDirWorld'],float); n=np.linalg.norm(v)
            return v/n if n>1e-9 else np.array([0.,0.,1.])
        return np.array(idx,float)
    # Fallback arah tulang khas Mixamo T-pose (sumbu bone -Y ke child umumnya): dipakai hanya bila rest tak tersedia.
    # NOTE: di-override oleh docs/rest-bone-axes.json yang di-generate viewer debug pertama kali.
    FALLBACK={
      'mixamorig:LeftArm':[0,-1,0],'mixamorig:LeftForeArm':[0,-1,0],'mixamorig:LeftHand':[0,-1,0],
      'mixamorig:RightArm':[0,-1,0],'mixamorig:RightForeArm':[0,-1,0],'mixamorig:RightHand':[0,-1,0],
      'mixamorig:Spine':[0,1,0],'mixamorig:Spine1':[0,1,0],'mixamorig:Spine2':[0,1,0],
      'mixamorig:Neck':[0,1,0],'mixamorig:Head':[0,1,0],
    }
    def R(name):
        if rest and name in rest and 'boneDirWorld' in rest[name]:
            v=np.array(rest[name]['boneDirWorld'],float); n=np.linalg.norm(v)
            if n>1e-9: return v/n
        v=np.array(FALLBACK.get(name,[0,1,0]),float); return v/np.linalg.norm(v)

    N=len(frames)
    # Segmen: (bone, landmarkA, landmarkB) - arah target B-A di frame-space subjek.
    # Frame subjek MediaPipe: x ke kanan gambar, y turun, z keluar layar. Konversi ke frame model Three (y-up, z keluar layar pemain):
    # v_model = (x_mp, -y_mp, -z_mp)  [z dibalik karena kamera menghadap pemain]
    def seg_dir(frame,a,b):
        p=frame.get('pose')
        if not p or a not in p or b not in p: return None
        A=np.array(p[a],float); B=np.array(p[b],float)
        v=np.array([B[0]-A[0], -(B[1]-A[1]), -(B[2]-A[2])])
        n=np.linalg.norm(v)
        return v/n if n>1e-9 else None

    segments=[
      ('mixamorig:LeftArm','lsh','lel'), ('mixamorig:LeftForeArm','lel','lwr'), ('mixamorig:LeftHand','lwr','lh'),
      ('mixamorig:RightArm','rsh','rel'), ('mixamorig:RightForeArm','rel','rwr'), ('mixamorig:RightHand','rwr','rh'),
      ('mixamorig:Spine','lhip','lsh'), ('mixamorig:Spine1','lhip','lsh'), ('mixamorig:Spine2','lsh','nose'),
      ('mixamorig:Neck','lsh','nose'), ('mixamorig:Head','lefteye','nose'),
    ]
    # urutan parent->child untuk chain lokal
    order=['mixamorig:Spine','mixamorig:Spine1','mixamorig:Spine2','mixamorig:Neck','mixamorig:Head',
           'mixamorig:LeftArm','mixamorig:LeftForeArm','mixamorig:LeftHand',
           'mixamorig:RightArm','mixamorig:RightForeArm','mixamorig:RightHand']
    parent={'mixamorig:Spine':None,'mixamorig:Spine1':'mixamorig:Spine','mixamorig:Spine2':'mixamorig:Spine1',
      'mixamorig:Neck':'mixamorig:Spine2','mixamorig:Head':'mixamorig:Neck',
      'mixamorig:LeftArm':'mixamorig:Spine2','mixamorig:LeftForeArm':'mixamorig:LeftArm','mixamorig:LeftHand':'mixamorig:LeftForeArm',
      'mixamorig:RightArm':'mixamorig:Spine2','mixamorig:RightForeArm':'mixamorig:RightArm','mixamorig:RightHand':'mixamorig:RightForeArm'}
    segmap={b:(a,c) for b,a,c in segments}

    bones={b:[] for b in order}
    curl={'left':{'thumb':[],'index':[],'middle':[],'ring':[],'pinky':[]},
          'right':{'thumb':[],'index':[],'middle':[],'ring':[],'pinky':[]}}
    FB={'thumb':1,'index':5,'middle':9,'ring':13,'pinky':17}

    for f in frames:
        worldQ={}
        for bone in order:
            a,b=segmap[bone]
            d=seg_dir(f,a,b)
            if d is None:
                # pakai world parent atau identity
                pw=worldQ.get(parent[bone]) if parent[bone] else None
                worldQ[bone]= pw if pw is not None else np.array([0.,0.,0.,1.])
                q_local=np.array([0.,0.,0.,1.])
            else:
                desired=q_shortest(R(bone), d)  # rotasi world yang membawa rest->target (approx, abaikan twist restQ)
                worldQ[bone]=desired
                if parent[bone]:
                    q_local=q_mul(q_inv(worldQ[parent[bone]]), desired)
                else:
                    q_local=desired
            bones[bone].append([round(float(v),5) for v in q_norm(q_local)])
        for side,key in (('left','hand_left'),('right','hand_right')):
            pts=f.get(key)
            for fn,base in FB.items():
                curl[side][fn].append(round(curl_of_finger(pts,base),4))

    out={'fps':fps,'duration':len(frames)/fps,'bones':bones,'fingerCurl':curl,
         'handTargets':{  # posisi pergelangan mentah (frame subjek) untuk IK runtime ke gitar
            'left':[f['pose']['lwr'] if f.get('pose') else None for f in frames],
            'right':[f['pose']['rwr'] if f.get('pose') else None for f in frames]}}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out), encoding='utf-8')
    print(f"baked {len(frames)} frames @ {fps}fps -> {OUT} ({OUT.stat().st_size/1e6:.2f} MB)")
    print('bones:', ', '.join(order))

if __name__=='__main__':
    main()
