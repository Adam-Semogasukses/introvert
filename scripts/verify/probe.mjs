const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || '').slice(0,800));
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:8080/index.html' });
await sleep(2500);
for (let i=0;i<50;i++){ const ok = await ev(`!!(window.__rigitar && window.__rigitar.boneWorld)`).catch(()=>false); if (ok) break; await sleep(1000); }
return await ev(`(() => { const R = window.__rigitar;
  const names = ['Hips','Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','LeftShoulder','RightShoulder'];
  const out = {};
  for (const n of names) out[n] = R.boneWorld(n);
  return { bones: out, guitar: R.guitarWorld(), targets: R.targets(), ik: R.ik, paramsTime: R.params.timeOverride }; })()`);
