const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:8080/debug.html' });
await sleep(2500);
for (let i=0;i<40;i++){ const ok = await ev(`!!window.__restAxes`).catch(()=>false); if (ok) break; await sleep(1000); }
// matikan unduhan otomatis yang membanjiri; ambil window.__restAxes
return await ev(`(() => {
  const A = window.__restAxes || {};
  const names = Object.keys(A);
  const pick = ['mixamorig:Hips','mixamorig:Spine','mixamorig:Spine1','mixamorig:Spine2','mixamorig:Neck','mixamorig:Head','mixamorig:HeadTop_End',
    'mixamorig:LeftShoulder','mixamorig:LeftArm','mixamorig:LeftForeArm','mixamorig:LeftHand',
    'mixamorig:RightShoulder','mixamorig:RightArm','mixamorig:RightForeArm','mixamorig:RightHand',
    'mixamorig:LeftUpLeg','mixamorig:LeftLeg','mixamorig:LeftFoot','mixamorig:RightUpLeg','mixamorig:RightLeg','mixamorig:RightFoot'];
  const out = {};
  for (const n of pick) out[n] = A[n] || null;
  return { total: names.length, hasMixamoHips: 'mixamorig:Hips' in A, hasMixamoHipsNoColon: 'mixamorigHips' in A, sample: names.slice(0,8), pick: out,
    bodyText: (document.getElementById('info')?.textContent||'') };
})()`);
