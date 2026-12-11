const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || '').slice(0,800));
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://localhost:8080/index.html' });
await sleep(2500);
for (let i=0;i<50;i++){ const ok = await ev(`!!(window.__rigitar && window.__rigitar.boneWorld)`).catch(()=>false); if (ok) break; await sleep(1000); }
await ev(`(() => { const R=window.__rigitar; R.params.timeOverride=0; R.params.showBeat=false;
  document.getElementById('playBtn')?.remove();
  document.querySelector('#hint')?.remove();
  document.querySelectorAll('.lil-gui').forEach(el=>el.style.display='none');
  document.querySelectorAll('canvas').forEach(c=>{ if(c.parentElement===document.body) c.style.position='fixed'; });
  return true; })()`);
const bonesToTrack = ['Spine','Spine2','Neck','Head','LeftArm','LeftForeArm','RightArm','RightForeArm','LeftHand','RightHand','LeftUpLeg','RightUpLeg'];
const frames = [];
for (let t=0; t<=197; t+=0.5) {
  await ev(`(() => { window.__rigitar.params.timeOverride=${t.toFixed(2)}; return true; })()`);
  await sleep(30);
  const snap = await ev(`(() => { const R=window.__rigitar; const out={t:R.time};
    for (const n of ${JSON.stringify(bonesToTrack)}) out[n]=R.boneQuatWorld(n);
    out.ikL=R.ik?.L?.err; out.ikR=R.ik?.R?.err; out.nan=false;
    for (const k in out) if (Array.isArray(out[k])) out.nan ||= out[k].some(v=>!isFinite(v));
    return out; })()`);
  frames.push(snap);
}
// analisis lonjakan antar sample (0.5s) — sebagai proxy stabilitas; lonjakan besar dicurigai
function ang(a,b){ if(!a||!b) return 0; let d=Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]); d=Math.min(1,d); return 2*Math.acos(d)*180/Math.PI; }
const report = { frames: frames.length, nanFrames: frames.filter(f=>f.nan).map(f=>f.t), maxJumpPerBone: {}, ikMaxErr: {L:0,R:0}, samples: [] };
for (const b of bonesToTrack) {
  let mx=0, mt=0;
  for (let i=1;i<frames.length;i++){ const a=ang(frames[i-1][b], frames[i][b]); if(a>mx){mx=a; mt=frames[i].t;} }
  report.maxJumpPerBone[b]=[Math.round(mx*10)/10, Math.round(mt*10)/10];
}
for (const f of frames){ report.ikMaxErr.L=Math.max(report.ikMaxErr.L, f.ikL||0); report.ikMaxErr.R=Math.max(report.ikMaxErr.R, f.ikR||0); }
// per-frame numerik padat 30fps pada quat lokal langsung (tanpa render): baca boneMapRef quat lokal tiap 1/30s lewat timeOverride step
const dense = await ev(`(async () => {
  const R=window.__rigitar; const bm=R.boneMapRef;
  const find=s=>{ const want=s.replace(/^mixamorig:/i,'').toLowerCase(); const k=Object.keys(bm).find(x=>x.toLowerCase().replace(/^mixamorig:?/i,'').endsWith(want)); return k?bm[k]:null; };
  const names=${JSON.stringify(bonesToTrack)};
  const prev={}; let maxJump=0, maxBone='', maxT=0, nan=0, count=0;
  const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  for(let f=0; f<30*198; f++){
    R.params.timeOverride=f/30;
    await nextFrame();
    for(const n of names){ const b=find(n); if(!b) continue;
      const q=[b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w];
      if(q.some(v=>!isFinite(v))){ nan++; continue; }
      const p=prev[n];
      if(p){ let d=Math.abs(q[0]*p[0]+q[1]*p[1]+q[2]*p[2]+q[3]*p[3]); d=Math.min(1,d); const a=2*Math.acos(d)*180/Math.PI;
        if(a>maxJump){maxJump=a; maxBone=n; maxT=f/30;} }
      prev[n]=q; count++;
    }
  }
  return {maxJumpPer30fps: Math.round(maxJump*100)/100, maxBone, maxT: Math.round(maxT*100)/100, nan, samples: count};
})()`);
report.dense30fps = dense;
// screenshots final (GUI tersembunyi)
const fs = await import('node:fs');
for (const s of [
  {f:'final-intro-front.png', t:8, v:'front'}, {f:'final-verse-front.png', t:20, v:'front'},
  {f:'final-chorus-front.png', t:80, v:'front'}, {f:'final-chorus-side.png', t:80.3, v:'side'},
  {f:'final-chorus-tq.png', t:81, v:'three-quarter'}, {f:'final-late-front.png', t:140, v:'front'},
  {f:'final-beatpeak.png', t:76.4, v:'front'},
]) {
  await ev(`(() => { const R=window.__rigitar; R.params.timeOverride=${s.t}; R.setCamera('${s.v}'); return true; })()`);
  await sleep(600);
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync('docs/verification/'+s.f, Buffer.from(shot.data,'base64'));
  console.log('SHOT final', s.f);
}
return report;
