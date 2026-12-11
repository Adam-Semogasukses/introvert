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
  document.getElementById('playBtn')?.remove(); document.querySelector('#hint')?.remove();
  document.querySelectorAll('.lil-gui').forEach(el=>el.style.display='none'); return true; })()`);
// dense check: langkah waktu 1/30s, baca quat lokal bone yang dilacak dari boneMapRef
// (applyBodyPose jalan tiap RAF; kita set timeOverride lalu tunggu 2 RAF)
const dense = await ev(`(async () => {
  const R=window.__rigitar; const bm=R.boneMapRef;
  const find=s=>{ const want=s.replace(/^mixamorig:/i,'').toLowerCase(); const k=Object.keys(bm).find(x=>x.toLowerCase().replace(/^mixamorig:?/i,'').endsWith(want)); return k?bm[k]:null; };
  const names=['Spine','Spine2','Neck','Head','LeftArm','LeftForeArm','RightArm','RightForeArm','LeftHand','RightHand','LeftUpLeg','RightUpLeg'];
  const bones={}; for(const n of names) bones[n]=find(n);
  const prev={}; let maxJump=0, maxBone='', maxT=0, nan=0, count=0;
  const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  for(let f=0; f<30*198; f++){
    R.params.timeOverride=f/30;
    await nextFrame();
    for(const n of names){ const b=bones[n]; if(!b) continue;
      const q=[b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w];
      if(q.some(v=>!isFinite(v))){ nan++; continue; }
      const p=prev[n];
      if(p){ let d=Math.abs(q[0]*p[0]+q[1]*p[1]+q[2]*p[2]+q[3]*p[3]); d=Math.min(1,d); const a=2*Math.acos(d)*180/Math.PI;
        if(a>maxJump){maxJump=a; maxBone=n; maxT=f/30;} }
      prev[n]=q; count++;
    }
  }
  return {maxJumpPer30fps: Math.round(maxJump*100)/100, maxBone, maxT: Math.round(maxT*100)/100, nan, samples: count, ik: R.ik};
})()`);
console.log('DENSE', JSON.stringify(dense));
const fs = await import('node:fs');
for (const s of [
  {f:'final-intro-front.png', t:8, v:'front'}, {f:'final-verse-front.png', t:20, v:'front'},
  {f:'final-chorus-front.png', t:80, v:'front'}, {f:'final-chorus-side.png', t:80.3, v:'side'},
  {f:'final-chorus-tq.png', t:81, v:'three-quarter'}, {f:'final-late-front.png', t:140, v:'front'},
  {f:'final-beatpeak.png', t:76.4, v:'front'},
]) {
  await ev(`(() => { const R=window.__rigitar; R.params.timeOverride=${s.t}; R.setCamera('${s.v}'); return true; })()`);
  await sleep(500);
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync('docs/verification/'+s.f, Buffer.from(shot.data,'base64'));
  console.log('SHOT final', s.f);
}
return dense;
