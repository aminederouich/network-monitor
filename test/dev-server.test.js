const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WebSocket = require('ws');

test('Vite sert les pages et transmet les mesures WebSocket au serveur de développement', { timeout: 20000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-dev-test-'));
  for (const file of ['server.js', 'outage-journal.js', 'availability-store.js', 'android-ping.js']) {
    fs.copyFileSync(path.join(__dirname, '..', file), path.join(dir, file));
  }
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));

  const script = "require('ping').promise.probe = async () => ({alive: true, time: 12, packetLoss: 0}); require(process.argv[1]);";
  const child = spawn(process.execPath, ['-e', script, path.join(dir, 'server.js')], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), NODE_PATH: path.join(__dirname, '..', 'node_modules') },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let vite;
  let ws;
  t.after(async () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, 'close');
    } else {
      ws?.terminate();
    }
    await vite?.close();
    if (child.exitCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Démarrage impossible : ${output}`)), 5000);
    child.stdout.on('data', () => {
      if (output.includes(`http://localhost:${port}`)) { clearTimeout(timer); resolve(); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Serveur arrêté (${code}) : ${output}`)); });
  });

  process.env.PORT = String(port);
  const { createServer } = await import('vite');
  vite = await createServer({
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 0, strictPort: true }
  });
  await vite.listen();
  const vitePort = vite.httpServer.address().port;
  for (const route of ['/', '/export', '/guide', '/export.html', '/guide.html']) {
    const response = await fetch(`http://127.0.0.1:${vitePort}${route}`, { headers: { accept: 'text/html' } });
    assert.equal(response.status, 200, route);
    assert.match(await response.text(), /src\/main\.jsx/, route);
  }

  ws = new WebSocket(`ws://127.0.0.1:${vitePort}/monitor-ws`);
  const [message] = await once(ws, 'message');
  assert.equal(JSON.parse(message.toString()).type, 'init');
});
