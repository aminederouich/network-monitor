const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WebSocket = require('ws');

async function unusedPort() {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

for (const serverFile of ['server.js', 'server-advanced.js']) {
  test(`${serverFile} diffuse et retrouve le journal après redémarrage`, { timeout: 15000 }, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-server-test-'));
    for (const file of [serverFile, 'outage-journal.js', 'availability-store.js', 'android-ping.js']) fs.copyFileSync(path.join(__dirname, '..', file), path.join(dir, file));
    fs.mkdirSync(path.join(dir, 'dist'));
    fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<!doctype html><title>Pulse test</title>');
    let child;
    t.after(async () => {
      if (child && child.exitCode === null) {
        child.kill();
        await once(child, 'exit');
      }
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const port = await unusedPort();
    const script = "require('ping').promise.probe = async host => ({alive: process.env.MOCK_ALIVE === 'yes' || host === '1.1.1.1', time: 12, packetLoss: 0}); require(process.argv[1]);";
    async function start(alive) {
      child = spawn(process.execPath, ['-e', script, path.join(dir, serverFile)], {
        env: { ...process.env, PORT: String(port), MOCK_ALIVE: alive ? 'yes' : 'no', NODE_PATH: path.join(__dirname, '..', 'node_modules') },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let output = '';
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.on('data', chunk => { output += chunk; });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Démarrage impossible : ${output}`)), 5000);
        const check = () => {
          if (output.includes(`http://localhost:${port}`)) { clearTimeout(timer); resolve(); }
        };
        child.stdout.on('data', check);
        child.once('exit', code => { clearTimeout(timer); reject(new Error(`Serveur arrêté (${code}) : ${output}`)); });
      });
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      const [initial] = await once(ws, 'message');
      return { ws, initial: JSON.parse(initial.toString()) };
    }
    let { ws, initial } = await start(false);
    assert.deepEqual(initial.outages, []);
    assert.equal(initial.lastSuccessAt, null);
    assert.equal(initial.availability.day.total, 0);
    assert.deepEqual(initial.targets.map(target => target.host), ['8.8.8.8', '1.1.1.1', '9.9.9.9']);
    const [offline] = await once(ws, 'message');
    const offlineData = JSON.parse(offline.toString());
    const outage = offlineData.outages[0];
    assert.equal(outage.end, null);
    assert.equal(offlineData.lastSuccessAt, null);
    assert.equal(offlineData.availability.day.percent, 0);
    assert.deepEqual(offlineData.targets.map(target => target.status), ['offline', 'online', 'offline']);
    for (const route of ['/', '/guide', '/export']) {
      const response = await fetch(`http://127.0.0.1:${port}${route}`);
      assert.equal(response.status, 200, route);
      assert.match(await response.text(), /<title>Pulse test<\/title>/, route);
    }
    for (const [oldPath, newPath] of [['/guide.html', '/guide'], ['/export.html', '/export'], ['/GUIDE.HTML/', '/guide']]) {
      const response = await fetch(`http://127.0.0.1:${port}${oldPath}?test=1`, { redirect: 'manual' });
      assert.equal(response.status, 301, oldPath);
      assert.equal(response.headers.get('location'), `${newPath}?test=1`, oldPath);
    }
    ws.terminate();
    child.kill();
    await once(child, 'exit');

    ({ ws, initial } = await start(true));
    assert.equal(initial.outages[0].id, outage.id);
    assert.equal(initial.outages[0].end, null);
    assert.equal(initial.availability.day.total, 1);
    const [online] = await once(ws, 'message');
    const onlineData = JSON.parse(online.toString());
    const recovered = onlineData.outages[0];
    assert.equal(recovered.id, outage.id);
    assert.ok(recovered.end);
    assert.equal(onlineData.lastSuccessAt, recovered.end);
    assert.equal(onlineData.availability.week.percent, 50);
    assert.ok(onlineData.targets.every(target => target.status === 'online'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'data', 'outages.json')))[0].end, recovered.end);
    const secondClient = new WebSocket(`ws://127.0.0.1:${port}`);
    const [snapshot] = await once(secondClient, 'message');
    assert.equal(JSON.parse(snapshot.toString()).lastSuccessAt, onlineData.lastSuccessAt);
    secondClient.terminate();
    ws.terminate();
  });
}
