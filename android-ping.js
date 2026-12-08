const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

function parseAndroidPing(code, stdout, stderr) {
  const output = `${stdout}\n${stderr}`;
  if (code === 0) {
    const match = /\btime[=<]\s*(\d+(?:\.\d+)?)\s*ms\b/i.exec(output);
    if (!match) throw new Error('Réponse ping Android reçue sans latence exploitable.');
    return { alive: true, time: Number(match[1]), packetLoss: 0 };
  }
  if (code === 1 && /(?:100(?:\.0+)?% packet loss|network is unreachable|no route to host)/i.test(output)) {
    return { alive: false, time: 0, packetLoss: 100 };
  }
  throw new Error(`Ping Android impossible : ${output.trim() || `code ${code}`}`);
}

async function probeAndroid(host) {
  let result;
  try {
    result = await execFileAsync('ping', ['-c', '1', '-W', '2', host], {
      timeout: 5000,
      env: { ...process.env, LANG: 'C', LC_ALL: 'C' }
    });
  } catch (error) {
    if (typeof error.code === 'number' && !error.killed) {
      return parseAndroidPing(error.code, error.stdout || '', error.stderr || '');
    }
    throw new Error(`Impossible d'exécuter ping sur Android : ${error.message}`, { cause: error });
  }
  return parseAndroidPing(0, result.stdout, result.stderr);
}

module.exports = { probeAndroid, parseAndroidPing };
