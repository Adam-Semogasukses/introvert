// Screenshot deterministik: pakai ?t= override. Usage: node shot.mjs <out.png> <time> <view>
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || '').slice(0,500));
  return r.result.value;
};
const shots = [
  { out: 'docs/verification/v2-t2-front.png', t: 2.0, view: 'front' },
  { out: 'docs/verification/v2-t2-side.png', t: 2.0, view: 'side' },
  { out: 'docs/verification/v2-t2-tq.png', t: 2.0, view: 'three-quarter' },
  { out: 'docs/verification/v2-t20-front.png', t: 20.0, view: 'front' },
  { out: 'docs/verification/v2-t20-side.png', t: 20.0, view: 'side' },
  { out: 'docs/verification/v2-t80-front.png', t: 80.0, view: 'front' },
  { out: 'docs/verification/v2-t80-tq.png', t: 80.0, view: 'three-quarter' },
  { out: 'docs/verification/v2-t140-front.png', t: 140.0, view: 'front' },
];
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://localhost:8080/index.html' });
await sleep(3000);
for (let i=0;i<50;i++){
  const ok = await ev(`!!(window.__rigitar && window.__rigitar.boneWorld)`).catch(()=>false);
  if (ok) break; await sleep(1000);
}
// matikan skeleton helper default (tidak), set mode screenshot: t override + kamera
await ev(`(() => { const R = window.__rigitar; R.params.timeOverride = 0; R.params.showBeat = false;
  document.getElementById('playBtn') && (document.getElementById('playBtn').style.display='none');
  const hint = document.querySelector('#hint'); hint && (hint.style.display='none'); return true; })()`);
const results = [];
for (const s of shots) {
  await ev(`(() => { const R = window.__rigitar; R.params.timeOverride = ${s.t}; R.setCamera('${s.view}'); return true; })()`);
  await sleep(650);
  const meta = await ev(`(() => { const R = window.__rigitar;
    return { t: R.time, ik: R.ik, leftHand: R.boneWorld('LeftHand'), rightHand: R.boneWorld('RightHand'),
      targets: R.targets(), guitar: R.guitarWorld() }; })()`);
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const fs = await import('node:fs');
  fs.writeFileSync(s.out, Buffer.from(shot.data, 'base64'));
  results.push({ ...s, meta });
  console.log('SHOT', s.out, 'ikErr L/R', meta.ik?.L?.err?.toFixed?.(3), meta.ik?.R?.err?.toFixed?.(3));
}
return results;
