// Minimal CDP driver pakai WebSocket bawaan Node 24 (tanpa package eksternal).
// Usage: node scripts/verify/cdp.mjs <script-file>
import fs from 'node:fs';
const scriptPath = process.argv[2];
const code = fs.readFileSync(scriptPath, 'utf8');
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const page = list.find(t => t.type === 'page') || list[0];
if (!page) { console.error('no page target'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); if (m.error) rej(new Error(JSON.stringify(m.error))); else res(m.result); }
  else if (m.method === 'Runtime.consoleAPICalled') {
    const txt = (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ');
    if (m.params.type === 'error') process.stderr.write('[console.error] ' + txt + '\n');
  } else if (m.method === 'Runtime.exceptionThrown') {
    process.stderr.write('[exception] ' + (m.params.exceptionDetails?.text || '') + ' ' + (m.params.exceptionDetails?.exception?.description || '') + '\n');
  }
};
const send = (method, params={}) => new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id:i, method, params})); });
const fn = new Function('send', 'sleep', 'codeArg', `return (async () => { ${code} })()`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  const out = await fn(send, sleep, null);
  console.log('RESULT_JSON:' + JSON.stringify(out));
} catch (e) { console.error('SCRIPT_ERROR', e.message); process.exitCode = 1; }
ws.close();
