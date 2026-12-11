const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:8080/debug.html' });
await sleep(2000);
for (let i=0;i<40;i++){ const ok = await ev(`!!window.__restAxes`).catch(()=>false); if (ok) break; await sleep(1000); }
return await ev(`(() => {
  const A = window.__restAxes || {};
  const names = Object.keys(A);
  const find = (re) => names.filter(n => re.test(n));
  const hipsN = names.find(n => /hips/i.test(n));
  const out = { total: names.length, hipsName: hipsN, mixamoCount: names.filter(n=>/mixamorig/i.test(n)).length,
    boneCount: names.filter(n=>/^Bone/.test(n)).length,
    mixNames: find(/mixamorig/i).slice(0,30),
    axes: {} };
  // ambil data untuk bone mixamo (nama asli) dan bone Tripo root
  const want = ['Hips','Spine','Spine1','Spine2','Neck','Head','HeadTop_End','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','LeftToeBase','RightToeBase'];
  for (const w of want) {
    const k = names.find(n => n.toLowerCase().endsWith(w.toLowerCase()) || n.toLowerCase().includes(w.toLowerCase()));
    out.axes[w] = k ? { key:k, ...A[k] } : null;
  }
  out.sampleNames = names;
  return out;
})()`);
